// Titan 3 numbers (#967): the order in which players first showed up on
// Titan 3, on or after the launch (`TITAN3_LAUNCH_AT`): a sign-in on titan.tf
// or in the launcher, or a game on a Titan server. Stored once on the user
// row: `titan3FirstSeenAt` (that first activity) and `titan3Number`. A number
// is never changed or reused. Each number is taken from the counter
// (models/member-numbers.ts) in the same transaction that writes it on the
// player, so the counter is always the count of numbered players.
//
// - `recordTitan3Activity` (Better Auth session create hook, game session
//   start, legacy connect) keeps the earliest activity and, once the backfill
//   is done, gives the player the next number.
// - `numberMembers` (member-numbers-sweep.ts, job `core-member-numbers`)
//   backfills from the sign-in, session and play logs stored since the
//   launch, then numbers any player the hooks missed.
import mongoose from "mongoose";

import { UserModel } from "../models/auth.model";
import {
	MEMBER_COUNTER_ID,
	MemberNumberCounterModel,
} from "../models/member-numbers";
import { ambientSession, withTransaction } from "./tx";

type Id = mongoose.Types.ObjectId;

export interface Candidate {
	_id: Id;
	image?: string | null;
	steamId?: string | null;
	titan3FirstSeenAt?: Date | null;
	titan3Number?: number | null;
}

/**
 * Titan 3 launch: 13 Dec 2026, 13:00 SGT, when the old site closed for the
 * cutover and the game servers moved to Titan 3 (the cutover window in
 * apps/web/src/lib/maintenance.test.ts; the release history's cutover
 * commits are from that day). Earlier sign-ins were preview testing and do
 * not count.
 */
export const TITAN3_LAUNCH_AT = new Date("2026-12-13T05:00:00.000Z");

/** `data_migrations` marker of the backfill. */
export const MEMBER_NUMBERS_MIGRATION_ID = "titan3-numbers-backfill";

/** How far a game server's clock may run ahead of ours. */
const CLOCK_SKEW_MS = 5 * 60_000;

/**
 * Seeded demo players (apps/server scripts/seed-demo) wear a bundled
 * placeholder avatar; the seed refuses to run in production.
 */
const DEMO_AVATAR = /^\/demo\//u;

/**
 * A real player. Every sign-in is a Steam sign-in, so a row without a
 * SteamID is not a player; seeded demo players are skipped too.
 */
export const isNumberedPlayer = (user: {
	image?: string | null;
	steamId?: string | null;
}): boolean => Boolean(user.steamId) && !DEMO_AVATAR.test(user.image ?? "");

/**
 * The time of a Titan 3 activity, or null when it does not count: not a
 * valid date (an empty or 1970 legacy date included), before the launch, or
 * in the future.
 */
export function titan3ActivityAt(at: unknown, now = new Date()): Date | null {
	if (!(at instanceof Date)) {
		return null;
	}
	const t = at.getTime();
	if (
		Number.isNaN(t) ||
		t < TITAN3_LAUNCH_AT.getTime() ||
		t > now.getTime() + CLOCK_SKEW_MS
	) {
		return null;
	}
	return at;
}

/** Players at once conflict on the counter: retried with backoff. */
const TX = { maxRetries: 20 };

/** The numbering stops: the row has a number or the counter is not ready. */
class NotNumbered extends Error {}

/**
 * Take the next number and write it on the player in one transaction, so the
 * counter only moves when a row gets the number: no gaps, and two first
 * activities at once never number one player twice. Null when the row has a
 * number already, has no first activity, or `ready` is asked and the
 * backfill has not finished.
 */
export async function numberPlayer(
	_id: Id,
	{ ready }: { ready: boolean }
): Promise<number | null> {
	// Inside someone else's transaction a stop would not undo the counter
	// step: leave the row to the sweep.
	if (ambientSession()) {
		return null;
	}
	try {
		return await withTransaction(async (session) => {
			const counter = await MemberNumberCounterModel.findOneAndUpdate(
				{ _id: MEMBER_COUNTER_ID, ...(ready ? { ready: true } : {}) },
				{ $inc: { seq: 1 } },
				{ projection: { seq: 1 }, returnDocument: "after", session }
			).lean();
			if (!counter) {
				throw new NotNumbered();
			}
			const written = await UserModel.updateOne(
				{
					_id,
					titan3FirstSeenAt: { $type: "date" },
					titan3Number: { $exists: false },
				},
				{ $set: { titan3Number: counter.seq } },
				{ session }
			);
			if (written.modifiedCount !== 1) {
				throw new NotNumbered();
			}
			return counter.seq;
		}, TX);
	} catch (error) {
		if (error instanceof NotNumbered) {
			return null;
		}
		throw error;
	}
}

/**
 * A player's activity (sign-in on the site or launcher, game on a Titan
 * server): keeps the earliest one as `titan3FirstSeenAt` until they have a
 * number, then gives them the next number once the backfill is done (before
 * that the backfill numbers them, in order). Returns the player's number.
 */
export async function recordTitan3Activity(
	userId: string | Id,
	at: Date = new Date()
): Promise<number | null> {
	const when = titan3ActivityAt(at);
	if (!(when && mongoose.isValidObjectId(userId))) {
		return null;
	}
	const _id = new mongoose.Types.ObjectId(String(userId));
	const user = await UserModel.findOneAndUpdate(
		{ _id, titan3Number: { $exists: false } },
		{ $min: { titan3FirstSeenAt: when } },
		{
			projection: { image: 1, steamId: 1 },
			returnDocument: "after",
		}
	).lean<Candidate | null>();
	if (!user) {
		return storedNumber(_id);
	}
	if (!isNumberedPlayer(user)) {
		return null;
	}
	// A second activity at once may lose the race: the winner's number.
	return (await numberPlayer(_id, { ready: true })) ?? storedNumber(_id);
}

async function storedNumber(_id: Id): Promise<number | null> {
	const row = await UserModel.findById(_id)
		.select({ titan3Number: 1 })
		.lean<Candidate | null>();
	return typeof row?.titan3Number === "number" ? row.titan3Number : null;
}

/** Players numbered so far: "No. 12 of <total>". */
export async function memberTotal(): Promise<number> {
	const counter = await MemberNumberCounterModel.findById(MEMBER_COUNTER_ID)
		.select({ seq: 1 })
		.lean();
	return counter?.seq ?? 0;
}
