// Admin XP hooks for in-game kicks, mutes, gags and warnings (#1164), from
// titan-admin's `admin.log {action}` (game/server-admin/log.ts). Run after
// the event commits; never throw (./ledger.ts `…Safely`).
//
// - kick, mute, gag and warn pay the actor once per event. A silence is a
//   mute and a gag of the same event; the ledger's same-target rule pays the
//   mute and records the gag at 0.
// - An unmute / ungag / unsilence takes back the latest paid mute / gag on
//   that player when other staff undo it within ADMIN_XP_COMM_OVERTURN_MS
//   (1 h), or its issuer within ADMIN_XP_SELF_UNDO_MS (10 minutes). Older
//   ones keep their XP (basecomm mutes end with the map or the session).
import {
	ADMIN_XP_COMM_OVERTURN_MS,
	ADMIN_XP_SELF_UNDO_MS,
} from "@hype/contracts/admin-xp";
import { AdminXpEventModel, type mongoose, UserModel } from "@hype/db";
import type { AdminLogAction } from "@hype/game-contract";

import { logEvent } from "../../lib/request-log";
import type { GameXpCtx } from "./hooks-bans";
import { grantAdminXpSafely, takeBackAdminXpSafely } from "./ledger";

type Id = string | mongoose.Types.ObjectId;
export type CommSource = "gag" | "kick" | "mute" | "warn";
export type Undone = "gag" | "mute";

/** The XP sources each `admin.log` action pays (the backfill reads these too). */
export const GRANTS: Partial<Record<AdminLogAction, readonly CommSource[]>> = {
	gag: ["gag"],
	kick: ["kick"],
	mute: ["mute"],
	silence: ["mute", "gag"],
	warn: ["warn"],
};

export const UNDOES: Partial<Record<AdminLogAction, readonly Undone[]>> = {
	ungag: ["gag"],
	unmute: ["mute"],
	unsilence: ["mute", "gag"],
};

export const VERBS: Record<CommSource, string> = {
	gag: "gagged",
	kick: "kicked",
	mute: "muted",
	warn: "warned",
};

export interface CommXpInput {
	action: AdminLogAction;
	/** The staff member who acted (null: no website account). */
	actorId: Id | null;
	at: Date;
	/** The `admin.log` GameEvent id (one grant per source per event). */
	eventId: string;
	targetSteamId: string;
	/** The game server's name. */
	where: string;
}

/** Why an undo takes a grant back, or null when the grant keeps its XP. */
export function commUndoTakesBack(
	grant: { createdAt: Date; userId: unknown },
	undoneById: Id | null,
	now: Date
): string | null {
	const age = now.getTime() - grant.createdAt.getTime();
	if (age < 0) {
		return null;
	}
	const own =
		undoneById !== null && String(grant.userId) === String(undoneById);
	if (own) {
		return age <= ADMIN_XP_SELF_UNDO_MS
			? "own action undone within 10 minutes"
			: null;
	}
	return age <= ADMIN_XP_COMM_OVERTURN_MS
		? "undone by other staff within 1 hour"
		: null;
}

/** The ledger's target keys of a player: their SteamID64 and user id. */
export async function targetKeys(steamId: string): Promise<string[]> {
	const user = await UserModel.findOne({ steamId }, { _id: 1 }).lean();
	return user ? [steamId, String(user._id)] : [steamId];
}

/** The latest paid, not taken back `source` grant on the player within the hour before `at`. */
export async function latestCommGrant(
	source: Undone,
	at: Date,
	keys: string[]
) {
	return await AdminXpEventModel.findOne({
		createdAt: {
			$gte: new Date(at.getTime() - ADMIN_XP_COMM_OVERTURN_MS),
			$lte: at,
		},
		kind: "grant",
		revokedAt: null,
		source,
		target: { $in: keys },
		xp: { $gt: 0 },
	})
		.sort({ createdAt: -1 })
		.lean();
}

async function takeBackLatest(
	source: Undone,
	input: CommXpInput,
	keys: string[]
): Promise<void> {
	const grant = await latestCommGrant(source, input.at, keys);
	const reason = grant
		? commUndoTakesBack(grant, input.actorId, input.at)
		: null;
	if (grant && reason) {
		await takeBackAdminXpSafely({
			at: input.at,
			reason: `${source} ${reason} on ${input.where}`,
			source,
			sourceId: grant.sourceId,
		});
	}
}

/** Pay or take back the XP of one recognised `admin.log` action. */
export async function adminXpForCommAction(input: CommXpInput): Promise<void> {
	const grants = GRANTS[input.action];
	if (grants && input.actorId) {
		for (const source of grants) {
			// biome-ignore lint/performance/noAwaitInLoops: in order, so the same-target rule pays the first
			await grantAdminXpSafely({
				at: input.at,
				reason: `${VERBS[source]} "${input.targetSteamId}"`,
				source,
				sourceId: input.eventId,
				target: { steamId: input.targetSteamId },
				userId: input.actorId,
				where: input.where,
			});
		}
		return;
	}
	const undoes = UNDOES[input.action];
	if (!undoes) {
		return;
	}
	try {
		const keys = await targetKeys(input.targetSteamId);
		for (const source of undoes) {
			// biome-ignore lint/performance/noAwaitInLoops: two lookups at most
			await takeBackLatest(source, input, keys);
		}
	} catch (error) {
		// The grants keep their XP; never blocks the event.
		logEvent(
			"warn",
			{ action: "admin_xp.take_back_failed", source: input.action },
			error
		);
	}
}

/** An `admin.log` line in game: pay or take back after the event commits. */
export function gameCommXp(
	ctx: GameXpCtx & { gameEventId: unknown; userId: Id | null },
	p: {
		action: AdminLogAction | null;
		kind: string;
		targetSteamId: string | null;
	}
): void {
	const { action, targetSteamId } = p;
	if (!(p.kind === "action" && action && targetSteamId)) {
		return;
	}
	ctx.afterCommit(() =>
		adminXpForCommAction({
			action,
			actorId: ctx.userId,
			at: ctx.occurredAt,
			eventId: String(ctx.gameEventId),
			targetSteamId,
			where: ctx.server.name,
		})
	);
}
