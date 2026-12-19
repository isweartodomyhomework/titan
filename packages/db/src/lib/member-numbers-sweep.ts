// The Titan 3 numbers backfill and sweep (#967, job `core-member-numbers`).
// The first run numbers every player with an activity since the launch, in
// order of their first one (then `_id` for a tie), from the logs already
// stored: Better Auth sign-in sessions (site, launcher and in-game), the
// device list, game server joins and game presences. Imported legacy rows
// (`legacyId`) never count. It also retires the first numbering, which ranked
// every account by `createdAt`. Later runs only scan the logs since the last
// run and number the players the hooks missed. Nothing is ever renumbered.
import mongoose from "mongoose";

import { SessionModel, UserModel } from "../models/auth.model";
import { DeviceSessionModel } from "../models/core";
import { GamePresenceModel } from "../models/game";
import {
	MEMBER_COUNTER_ID,
	MemberNumberCounterModel,
} from "../models/member-numbers";
import { ServerConnectModel } from "../models/servers/player-activity";
import {
	type Candidate,
	isNumberedPlayer,
	MEMBER_NUMBERS_MIGRATION_ID,
	numberPlayer,
	TITAN3_LAUNCH_AT,
	titan3ActivityAt,
} from "./member-numbers";

type Id = mongoose.Types.ObjectId;

/** First activity per user id. */
type Firsts = Map<string, Date>;

/** How long a new activity's own hook has before the sweep numbers it. */
export const HOOK_GRACE_MS = 5 * 60_000;

/** Each sweep scans again this much before the last one ended. */
const OVERLAP_MS = 60 * 60_000;

/** Users looked up per query. */
const CHUNK = 1000;

/** The counter and index of the first numbering (by `createdAt`). */
const RETIRED_COUNTER_ID = "titan3";
const RETIRED_INDEX = "memberNumber_1";

function chunks<T>(list: T[]): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < list.length; i += CHUNK) {
		out.push(list.slice(i, i + CHUNK));
	}
	return out;
}

function keep(firsts: Firsts, id: string, at: Date): void {
	const prev = firsts.get(id);
	if (!prev || at.getTime() < prev.getTime()) {
		firsts.set(id, at);
	}
}

interface Group {
	_id: { s?: string | null; u?: Id | null };
	at: unknown;
}

const firstBy = (field: string) => [
	{
		$group: {
			_id: { s: "$steamId", u: "$userId" },
			at: { $min: `$${field}` },
		},
	},
];

/**
 * Every player's first activity in [from, to) in the stored logs. A row
 * without a user id is matched by SteamID; legacy, empty, pre-launch and
 * future dates are left out.
 */
export async function firstActivities(
	from: Date,
	to: Date,
	now = new Date()
): Promise<Firsts> {
	const span = { $gte: from, $lt: to };
	const fresh = { legacyId: { $exists: false } };
	const groups = await Promise.all([
		SessionModel.aggregate<Group>([
			// Staff viewing as a player (impersonation) is not the player's.
			{ $match: { createdAt: span, impersonatedBy: { $in: [null, ""] } } },
			...firstBy("createdAt"),
		]),
		DeviceSessionModel.aggregate<Group>([
			{ $match: { createdAt: span, ...fresh } },
			...firstBy("createdAt"),
		]),
		ServerConnectModel.aggregate<Group>([
			{ $match: { createdAt: span, ...fresh } },
			...firstBy("createdAt"),
		]),
		GamePresenceModel.aggregate<Group>([
			{ $match: { startedAt: span } },
			...firstBy("startedAt"),
		]),
	]);
	const firsts: Firsts = new Map();
	const bySteam: Firsts = new Map();
	for (const row of groups.flat()) {
		const at = titan3ActivityAt(row.at, now);
		if (!at) {
			continue;
		}
		if (row._id.u) {
			keep(firsts, String(row._id.u), at);
		} else if (row._id.s) {
			keep(bySteam, row._id.s, at);
		}
	}
	const users = await Promise.all(
		chunks([...bySteam.keys()]).map((part) =>
			UserModel.find({ steamId: { $in: part } })
				.select({ steamId: 1 })
				.lean<Candidate[]>()
		)
	);
	for (const user of users.flat()) {
		const at = user.steamId ? bySteam.get(user.steamId) : undefined;
		if (at) {
			keep(firsts, String(user._id), at);
		}
	}
	return firsts;
}

interface Queued {
	_id: Id;
	at: Date;
}

/** The players of `firsts` still without a number, first activity first. */
async function queueOf(firsts: Firsts, now: Date) {
	const rows = await Promise.all(
		chunks([...firsts.keys()]).map((part) =>
			UserModel.find({
				_id: { $in: part.map((id) => new mongoose.Types.ObjectId(id)) },
				titan3Number: { $exists: false },
			})
				.select({ image: 1, steamId: 1, titan3FirstSeenAt: 1 })
				.lean<Candidate[]>()
		)
	);
	const queue: Queued[] = [];
	let skipped = 0;
	for (const row of rows.flat()) {
		if (!isNumberedPlayer(row)) {
			skipped += 1;
			continue;
		}
		const found = firsts.get(String(row._id)) as Date;
		const stored = titan3ActivityAt(row.titan3FirstSeenAt, now);
		queue.push({
			_id: row._id,
			at: stored && stored.getTime() < found.getTime() ? stored : found,
		});
	}
	queue.sort(
		(a, b) =>
			a.at.getTime() - b.at.getTime() ||
			String(a._id).localeCompare(String(b._id))
	);
	return { queue, skipped };
}

/** Store the player's first activity, then give them the next number. */
async function numberInOrder(player: Queued): Promise<boolean> {
	await UserModel.updateOne(
		{ _id: player._id, titan3Number: { $exists: false } },
		{ $min: { titan3FirstSeenAt: player.at } }
	);
	return (await numberPlayer(player._id, { ready: false })) !== null;
}

/** Retire the first numbering (by `createdAt`): field, counter and index. */
async function retireCreatedAtNumbers(): Promise<void> {
	await UserModel.collection.updateMany(
		{ memberNumber: { $exists: true } },
		{ $unset: { memberNumber: "" } }
	);
	await MemberNumberCounterModel.collection.deleteOne({
		_id: RETIRED_COUNTER_ID as never,
	});
	await UserModel.collection.dropIndex(RETIRED_INDEX).catch(() => undefined);
}

export interface MemberNumberRun {
	/** Players numbered by this run. */
	numbered: number;
	/** The backfill had finished at the end of the run. */
	ready: boolean;
	/** Users with an activity left without a number (not a player). */
	skipped: number;
	/** Players numbered so far. */
	total: number;
}

/**
 * Number every player whose first Titan 3 activity is in the logs, in order.
 * Idempotent: only adds a number where none is set. A run that stops early
 * (abort) leaves the backfill not ready and the next run carries on in order.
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
	// The backfill reads everything since the launch; a sweep reads the logs
	// since the last run and leaves the newest to their own hooks.
	const to = wasReady ? new Date(now.getTime() - HOOK_GRACE_MS) : now;
	const scannedTo = counter?.scannedTo?.getTime() ?? 0;
	const from = new Date(
		Math.max(TITAN3_LAUNCH_AT.getTime(), wasReady ? scannedTo - OVERLAP_MS : 0)
	);
	const firsts = await firstActivities(from, to, now);
	// Players whose first activity a hook stored but who have no number yet.
	const waiting = await UserModel.find({
		titan3FirstSeenAt: { $lt: to, $type: "date" },
		titan3Number: { $exists: false },
	})
		.select({ titan3FirstSeenAt: 1 })
		.lean<Candidate[]>();
	for (const user of waiting) {
		const at = titan3ActivityAt(user.titan3FirstSeenAt, now);
		if (at) {
			keep(firsts, String(user._id), at);
		}
	}
	const { queue, skipped } = await queueOf(firsts, now);
	let numbered = 0;
	for (const player of queue) {
		if (signal?.aborted) {
			break;
		}
		// One at a time, in order: each takes the next number.
		// biome-ignore lint/performance/noAwaitInLoops: sequential by design
		if (await numberInOrder(player)) {
			numbered += 1;
		}
	}
	if (!signal?.aborted) {
		await MemberNumberCounterModel.updateOne(
			{ _id: MEMBER_COUNTER_ID },
			{ $set: { ready: true, scannedTo: to } }
		);
		if (!wasReady) {
			await retireCreatedAtNumbers();
			await mongoose.connection
				.collection<{ _id: string; at: Date; changed: number }>(
					"data_migrations"
				)
				.updateOne(
					{ _id: MEMBER_NUMBERS_MIGRATION_ID },
					{ $setOnInsert: { at: new Date(), changed: numbered } },
					{ upsert: true }
				);
		}
	}
	const after = await MemberNumberCounterModel.findById(MEMBER_COUNTER_ID)
		.select({ ready: 1, seq: 1 })
		.lean();
	return {
		numbered,
		ready: Boolean(after?.ready),
		skipped,
		total: after?.seq ?? 0,
	};
}
