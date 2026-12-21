// server-admin: `admin.log` — staff actions logged in game (legacy
// titan/event.sp `OnLogAction` → `INSERT INTO serverlogs`) and fail-open
// checks while the API was degraded (§7.5: every such join is reviewable):
// `banCheckSkipped` (joined without a ban check) and `rolesCheckSkipped` (the
// roles section failed: the player kept the last cached flags, or none).
// A fail-open join also opens (or bumps) the server's alert of that kind,
// shown with the other alerts on the staff game API page; a new alert is
// posted to the staff Discord channel. An alert quiet for 24 h is closed by
// the next skip, which opens a fresh one. docs/game/STAFF-SYNC.md
// A recognised kick, mute, gag, silence or warning (`action`) pays the actor
// admin XP, and its undo can take it back (admin-xp/hooks-comms.ts).
import type { mongoose } from "@hype/db";
import { GameAlertModel, ServerLogModel } from "@hype/db";
import { adminLog } from "@hype/game-contract";

import { gameCommXp } from "../../admin-xp/hooks-comms";
import { registerEvent, storePayloadAs } from "../core/registry";
import type { GameServerCtx } from "../core/types";
import { hideIps, hidePayloadIps } from "./ip-bans";
import { postAdminDiscord } from "./notify";

type SkipKind = "banCheckSkipped" | "rolesCheckSkipped";
const SKIP_QUIET_MS = 24 * 60 * 60 * 1000;

const SKIPS: Record<
	SkipKind,
	{ alert: string; discord: string; log: string; title: string }
> = {
	banCheckSkipped: {
		alert:
			"Players joined without a ban check (game API degraded or the bans section missing): bans were not enforced for them.",
		discord:
			"players are joining without a ban check (%s). Bans are not enforced until the API answers.",
		log: "joined without a ban check (game API degraded)",
		title: "Ban checks skipped",
	},
	rolesCheckSkipped: {
		alert:
			"Players joined while the roles section failed (game API degraded): they kept their last cached admin flags, so recent staff changes did not reach them.",
		discord:
			"admin flags could not be refreshed (%s). Players keep their last cached flags until the API answers.",
		log: "joined without a roles check (game API degraded, cached flags kept)",
		title: "Roles checks skipped",
	},
};

const isSkipKind = (kind: string): kind is SkipKind => kind in SKIPS;

/** Open or bump the server's `kind` alert. True when it was opened. */
export async function flagCheckSkipped(
	kind: SkipKind,
	server: GameServerCtx,
	reason: string,
	at: Date,
	session?: mongoose.ClientSession
): Promise<boolean> {
	const open = { kind, resolvedAt: null, serverId: server._id };
	const quietSince = new Date(at.getTime() - SKIP_QUIET_MS);
	await GameAlertModel.updateMany(
		{ ...open, "data.lastAt": { $lt: quietSince } },
		{ $set: { resolvedAt: at } },
		{ session }
	);
	const res = await GameAlertModel.updateOne(
		open,
		{
			$inc: { "data.joins": 1 },
			$set: { "data.lastAt": at, "data.lastReason": reason || "unknown" },
			$setOnInsert: { message: SKIPS[kind].alert },
		},
		{ session, upsert: true }
	);
	return res.upsertedCount > 0;
}

/** Open or bump the server's `banCheckSkipped` alert. True when it was opened. */
export const flagBanCheckSkipped = (
	server: GameServerCtx,
	reason: string,
	at: Date,
	session?: mongoose.ClientSession
): Promise<boolean> =>
	flagCheckSkipped("banCheckSkipped", server, reason, at, session);

export function registerAdminLog(): void {
	// The game events view keeps these 400 days: no address in a message.
	storePayloadAs(adminLog, hidePayloadIps);
	registerEvent(adminLog, async (ctx, p, session) => {
		if (!ctx.steamId) {
			return ctx.reject("NO_ACTOR");
		}
		const name = p.name || ctx.profile?.name || "";
		const skip = isSkipKind(p.kind) ? p.kind : null;
		// Moderators read this log: no address, wherever the plugin left one (#673).
		const text = hideIps(p.message);
		const message = skip
			? `"${name} <${ctx.steamId}><>" ${SKIPS[skip].log}${text ? `: ${text}` : ""}`
			: text;
		const [doc] = await ServerLogModel.create(
			[
				{
					actorId: ctx.userId ?? undefined,
					createdAt: ctx.occurredAt,
					hostname: ctx.server.name,
					message,
					name,
					status: "optional",
					steamId: ctx.steamId,
				},
			],
			{ session }
		);
		const opened =
			!!skip &&
			(await flagCheckSkipped(skip, ctx.server, text, ctx.occurredAt, session));
		if (skip && opened) {
			// Best effort, outside the transaction's fate: never throws.
			postAdminDiscord(
				SKIPS[skip].title,
				`${ctx.server.name}: ${SKIPS[skip].discord.replace("%s", text || "unknown")}`
			).catch(() => undefined);
		}
		gameCommXp(ctx, p);
		ctx.audit({
			kind: p.kind,
			...(p.targetSteamId ? { targetSteamId: p.targetSteamId } : {}),
		});
		return { logId: doc ? String(doc._id) : null };
	});
}
