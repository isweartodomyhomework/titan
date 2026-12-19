// Titan 3 numbers: the order in which players first signed in to titan.tf
// (the Better Auth `user` row is made then: `createdAt`, then `_id` for ties).
// Stored once on `user.memberNumber` and never changed; the counter document
// (models/member-numbers.ts) only counts up, so a number is never reused, not
// even after an account is deleted or banned.
//
// - `numberMembers` (job `core-member-numbers`) is the one-time backfill: it
//   numbers everyone who signed in before the counter existed, oldest first,
//   then marks the counter ready. Later runs only number rows the sign-in
//   hook missed. It only adds the field; it never changes a number.
// - `assignMemberNumber` (Better Auth user create hook) gives each new
//   sign-in the next number once the counter is ready.
import mongoose from "mongoose";

import { UserModel } from "../models/auth.model";
import {
	MEMBER_COUNTER_ID,
	MemberNumberCounterModel,
} from "../models/member-numbers";

type Id = mongoose.Types.ObjectId;

interface Candidate {
	_id: Id;
	image?: string | null;
	memberNumber?: number | null;
	steamId?: string | null;
}

/** `data_migrations` marker of the first backfill. */
export const MEMBER_NUMBERS_MIGRATION_ID = "member-numbers-backfill";

/**
 * Seeded demo players (apps/server scripts/seed-demo) wear a bundled
 * placeholder avatar; the seed refuses to run in production.
 */
const DEMO_AVATAR = /^\/demo\//u;

/**
 * A real player's sign-in. Every sign-in is a Steam sign-in, so a row
 * without a SteamID is not a player; seeded demo players are skipped too.
 */
export const isNumberedPlayer = (user: Candidate): boolean =>
	Boolean(user.steamId) && !DEMO_AVATAR.test(user.image ?? "");

/** How long a new sign-in's own hook has before the sweep numbers it. */
export const HOOK_GRACE_MS = 5 * 60_000;

/** Rows numbered per counter step in the backfill. */
const BATCH = 500;

/**
 * Take `count` numbers from the counter: the last one, or null when the
 * filter (for example `ready: true`) does not match.
 */
async function take(
	count: number,
	filter: Record<string, unknown> = {}
): Promise<number | null> {
	const counter = await MemberNumberCounterModel.findOneAndUpdate(
		{ _id: MEMBER_COUNTER_ID, ...filter },
		{ $inc: { seq: count } },
		{ projection: { seq: 1 }, returnDocument: "after" }
	).lean();
	return counter ? counter.seq : null;
}

/** Write `numbers[i]` on `users[i]`, only where no number is set. */
async function give(users: Id[], last: number): Promise<number> {
	if (users.length === 0) {
		return 0;
	}
	const first = last - users.length + 1;
	const result = await UserModel.bulkWrite(
		users.map((_id, i) => ({
			updateOne: {
				filter: { _id, memberNumber: { $exists: false } },
				update: { $set: { memberNumber: first + i } },
			},
		})),
		{ ordered: true }
	);
	return result.modifiedCount;
}

/**
 * The next number for a new sign-in (Better Auth user create hook). Null
 * when the row is not a player or the first backfill has not finished (it
 * numbers the row then, in order). Never changes a number already set.
 */
export async function assignMemberNumber(
	userId: string | Id
): Promise<number | null> {
	const _id = new mongoose.Types.ObjectId(String(userId));
	const user = await UserModel.findById(_id)
		.select({ image: 1, memberNumber: 1, steamId: 1 })
		.lean<Candidate | null>();
	if (!user) {
		return null;
	}
	if (typeof user.memberNumber === "number") {
		return user.memberNumber;
	}
	if (!isNumberedPlayer(user)) {
		return null;
	}
	const n = await take(1, { ready: true });
	if (n === null) {
		return null;
	}
	return (await give([_id], n)) === 1 ? n : null;
}

export interface MemberNumberRun {
	/** Rows numbered by this run. */
	numbered: number;
	/** The counter was ready (the first backfill had finished) at the end. */
	ready: boolean;
	/** Rows left without a number (not a player's sign-in). */
	skipped: number;
	/** The last number handed out. */
	total: number;
}

/**
 * Number every player without one, oldest sign-in first. Idempotent: only
 * adds `memberNumber` where it is missing. A run that stops early (abort)
 * leaves the counter not ready and the next run carries on in order.
 */
export async function numberMembers({
	now = new Date(),
	signal,
}: {
	now?: Date;
	signal?: AbortSignal;
} = {}): Promise<MemberNumberRun> {
	const counter = await MemberNumberCounterModel.findOneAndUpdate(
		{ _id: MEMBER_COUNTER_ID },
		{ $setOnInsert: { ready: false, seq: 0 } },
		{ returnDocument: "after", upsert: true }
	).lean();
	const wasReady = Boolean(counter?.ready);
	// Before the first backfill finished, everyone up to now; after it only
	// rows the sign-in hook missed (it numbers new rows within seconds).
	const cutoff = wasReady ? new Date(now.getTime() - HOOK_GRACE_MS) : now;
	const cursor = UserModel.find({
		createdAt: { $lte: cutoff },
		memberNumber: { $exists: false },
	})
		.select({ image: 1, steamId: 1 })
		.sort({ createdAt: 1, _id: 1 })
		.lean<Candidate[]>()
		.cursor();
	let numbered = 0;
	let skipped = 0;
	let batch: Id[] = [];
	const flush = async () => {
		const last = await take(batch.length);
		numbered += last === null ? 0 : await give(batch, last);
		batch = [];
	};
	for await (const user of cursor) {
		if (signal?.aborted) {
			break;
		}
		if (!isNumberedPlayer(user)) {
			skipped += 1;
			continue;
		}
		batch.push(user._id);
		if (batch.length >= BATCH) {
			await flush();
		}
	}
	if (batch.length > 0) {
		await flush();
	}
	let ready = wasReady;
	if (!(wasReady || signal?.aborted)) {
		await MemberNumberCounterModel.updateOne(
			{ _id: MEMBER_COUNTER_ID },
			{ $set: { ready: true } }
		);
		await mongoose.connection
			.collection<{ _id: string; at: Date; changed: number }>("data_migrations")
			.updateOne(
				{ _id: MEMBER_NUMBERS_MIGRATION_ID },
				{ $setOnInsert: { at: new Date(), changed: numbered } },
				{ upsert: true }
			);
		ready = true;
	}
	const after = await MemberNumberCounterModel.findById(MEMBER_COUNTER_ID)
		.select({ seq: 1 })
		.lean();
	return { numbered, ready, skipped, total: after?.seq ?? 0 };
}

/** The last number handed out: "No. 12 of <total>". */
export async function memberTotal(): Promise<number> {
	const counter = await MemberNumberCounterModel.findById(MEMBER_COUNTER_ID)
		.select({ seq: 1 })
		.lean();
	return counter?.seq ?? 0;
}
