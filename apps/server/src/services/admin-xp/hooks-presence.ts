// Admin XP for time on game servers (#1164), from titan-admin's
// `admin.presence` reports (game/server-admin/presence.ts). Run after the
// report commits; never throws.
//
// - Counted: a report's `activeSeconds` of staff whose rights cover the
//   server (the handler's audit `active`), only from reports with at least
//   ADMIN_PRESENCE_MIN_HUMANS humans on.
// - Every ADMIN_XP_SERVER_TIME_BLOCK_MIN (30) counted minutes in a UTC day
//   pay one `server_time` grant, keyed by the staff member, the day and the
//   block number, so a replayed or late report never pays a block twice.
//   Blocks stop at the daily server time cap (6 blocks of 10 XP = 60).
import {
	ADMIN_XP_BASE,
	ADMIN_XP_SERVER_TIME_BLOCK_MIN,
	ADMIN_XP_SERVER_TIME_DAILY_CAP,
} from "@hype/contracts/admin-xp";
import { AdminXpEventModel, GameEventModel, UserModel } from "@hype/db";
import { ADMIN_PRESENCE_MIN_HUMANS } from "@hype/game-contract";

import { logEvent } from "../../lib/request-log";
import type { GameXpCtx } from "./hooks-bans";
import { adminXpKey, grantAdminXpSafely } from "./ledger";
import { utcDayStart } from "./rules";

const DAY_MS = 86_400_000;
/** Reports may reach the API a little before their (skewed) occurredAt. */
const RECEIVED_SLACK_MS = 60 * 60 * 1000;
const BLOCK_SECONDS = ADMIN_XP_SERVER_TIME_BLOCK_MIN * 60;
/** Blocks a day can pay before the server time cap. */
export const SERVER_TIME_MAX_BLOCKS = Math.floor(
	ADMIN_XP_SERVER_TIME_DAILY_CAP / ADMIN_XP_BASE.server_time
);

/** Paid blocks of `seconds` counted in a day. */
export const serverTimeBlocks = (seconds: number): number =>
	Math.min(SERVER_TIME_MAX_BLOCKS, Math.floor(seconds / BLOCK_SECONDS));

/** "YYYY-MM-DD" of `at`'s UTC day. */
export const dayKey = (at: Date) => utcDayStart(at).toISOString().slice(0, 10);

/** The ledger id of a staff member's n-th server time block on a day. */
export const blockId = (userId: string, at: Date, n: number) =>
	`${userId}:${dayKey(at)}:${n}`;

/** Counted active seconds of `steamId` on `at`'s UTC day, every server. */
export async function activeSecondsOn(
	steamId: string,
	at: Date
): Promise<number> {
	const start = utcDayStart(at);
	const end = new Date(start.getTime() + DAY_MS);
	const [row] = await GameEventModel.aggregate<{ seconds: number }>([
		{
			$match: {
				class: "admin",
				"extra.active.steamId": steamId,
				"extra.humans": { $gte: ADMIN_PRESENCE_MIN_HUMANS },
				occurredAt: { $gte: start, $lt: end },
				receivedAt: { $gte: new Date(start.getTime() - RECEIVED_SLACK_MS) },
				status: "applied",
				type: "admin.presence",
			},
		},
		{ $unwind: "$extra.active" },
		{ $match: { "extra.active.steamId": steamId } },
		{ $group: { _id: null, seconds: { $sum: "$extra.active.seconds" } } },
	]);
	return row?.seconds ?? 0;
}

export interface ServerTimeXpInput {
	at: Date;
	steamId: string;
	/** The game server's name. */
	where: string;
}

/** Pay the `server_time` blocks the staff member completed that UTC day. */
export async function adminXpForServerTime(
	input: ServerTimeXpInput
): Promise<void> {
	try {
		const user = await UserModel.findOne(
			{ steamId: input.steamId },
			{ _id: 1 }
		).lean();
		if (!user) {
			return;
		}
		const userId = String(user._id);
		const last = blockId(userId, input.at, SERVER_TIME_MAX_BLOCKS);
		const capped = await AdminXpEventModel.exists({
			key: adminXpKey("server_time", last, "grant"),
		});
		if (capped) {
			return;
		}
		const blocks = serverTimeBlocks(
			await activeSecondsOn(input.steamId, input.at)
		);
		for (let n = 1; n <= blocks; n += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: in order, so the cap cuts the last blocks
			await grantAdminXpSafely({
				at: input.at,
				reason: `${ADMIN_XP_SERVER_TIME_BLOCK_MIN} minutes active on game servers (${dayKey(input.at)}, block ${n})`,
				source: "server_time",
				sourceId: blockId(userId, input.at, n),
				userId,
				where: input.where,
			});
		}
	} catch (error) {
		logEvent(
			"warn",
			{ action: "admin_xp.server_time_failed", steamId: input.steamId },
			error
		);
	}
}

/** An `admin.presence` report: pay its active staff after it commits. */
export function gamePresenceXp(
	ctx: GameXpCtx,
	humans: number,
	active: readonly { steamId: string }[]
): void {
	if (humans < ADMIN_PRESENCE_MIN_HUMANS || active.length === 0) {
		return;
	}
	ctx.afterCommit(async () => {
		await Promise.all(
			active.map((entry) =>
				adminXpForServerTime({
					at: ctx.occurredAt,
					steamId: entry.steamId,
					where: ctx.server.name,
				})
			)
		);
	});
}
