// Guild weekly scores: what each guild scored in a closed week, where it
// finished among the guilds that scored, and the week's best member, kept in
// guild_week_scores so the results page (and later features) read a fixed
// number instead of adding up runs again.
// - a member's points of a week are their counted parts of the week's picked
//   contracts (each capped at 20% of the goal, contract-bars.ts), added up;
// - the guild's score is its best COUNTED_MEMBERS members' points
//   (guilds-rules `weekScore`);
// - the row is written once, in the transaction that closes the week
//   (contract-weeks.ts), from the same points that froze its bars. Weeks
//   closed before this existed are scored by the job for the last
//   BACKFILL_WEEKS weeks, from the runs and the members of today;
// - once no guild's week of that Monday is open, every row of the week gets
//   its `place` (ties share one) and `of` (guilds that scored). Until then a
//   read counts the place from the rows there are.
// Read with `readGuildWeekScore` (one guild, one week) or `guildWeekResults`
// (the results page DTO). Nothing here pays anything.

import { pickedGoal } from "@hype/contracts/guild-picks-rules";
import type {
	GuildWeekResults,
	GuildWeekStanding,
} from "@hype/contracts/guild-week-scores";
import {
	COUNTED_MEMBERS,
	countedPart,
	weekScore,
} from "@hype/contracts/guilds-rules";
import { WEEK_MS, weekStart } from "@hype/contracts/guilds-week";
import { GuildContractWeekModel, GuildWeekScoreModel } from "@hype/db";

import { loadUserCards } from "../core/user-cards";
import {
	iso,
	pointsOf,
	type RawPoints,
	toPlayer,
	type WeekLean,
} from "./contract-bars";
import { type ObjectId, oid, type Session } from "./guards";

/** Closed weeks the job scores when they have no row yet (last week and the one before). */
export const BACKFILL_WEEKS = 2;

export interface MemberPoints {
	points: number;
	userId: ObjectId;
}

/** One guild's stored week, as `readGuildWeekScore` returns it. */
export interface GuildWeekScoreRead {
	/** The member with the most points; null when nobody scored. */
	best: MemberPoints | null;
	/** Members whose points made the score. */
	counted: number;
	/** True once every guild's week of that Monday was scored and placed. */
	final: boolean;
	guildId: ObjectId;
	/** Every member who scored, highest first. */
	members: MemberPoints[];
	/** Guilds that scored that week. */
	of: number;
	/** 1 for the best score; null without points. */
	place: number | null;
	score: number;
	weekStart: Date;
}

interface ScoreLean {
	_id: ObjectId;
	best?: MemberPoints | null;
	counted: number;
	guildId: ObjectId;
	members?: MemberPoints[];
	of?: number | null;
	place?: number | null;
	placedAt?: Date | null;
	score: number;
	weekStart: Date;
}

/** Each member's points of a week, highest first (ties by user id). */
export function memberPointsOf(week: WeekLean, raw: RawPoints): MemberPoints[] {
	const goal = pickedGoal(week.members);
	const picked = new Set(week.picks.map((p) => String(p.contractId)));
	const sums = new Map<string, number>();
	for (const [contractId, byUser] of raw) {
		if (!picked.has(contractId)) {
			continue;
		}
		for (const [userId, points] of byUser) {
			sums.set(userId, (sums.get(userId) ?? 0) + countedPart(points, goal));
		}
	}
	return [...sums]
		.filter(([, points]) => points > 0)
		.sort(([a, pa], [b, pb]) => pb - pa || a.localeCompare(b))
		.map(([userId, points]) => ({ points, userId: oid(userId) }));
}

/**
 * Places of one week's scores, in the order given: 1 for the highest, ties
 * share a place (1, 2, 2, 4), null for a score of 0.
 */
export function placesOf(scores: readonly number[]): (number | null)[] {
	return scores.map((score) =>
		score > 0 ? scores.filter((other) => other > score).length + 1 : null
	);
}

/**
 * Store a closed week's score once. A second call for the same guild and
 * week changes nothing (`$setOnInsert`), so the first numbers stay.
 */
export async function recordGuildWeekScore(
	week: WeekLean,
	raw: RawPoints,
	session?: Session
): Promise<void> {
	const members = memberPointsOf(week, raw);
	const { counted, score } = weekScore(members.map((m) => m.points));
	await GuildWeekScoreModel.updateOne(
		{ guildId: week.guildId, weekStart: week.weekStart },
		{
			$setOnInsert: {
				...(members[0] ? { best: members[0] } : {}),
				counted,
				guildId: week.guildId,
				members,
				score,
				weekStart: week.weekStart,
			},
		},
		{ upsert: true, ...(session ? { session } : {}) }
	);
}

/** Score the closed weeks of `startMs` that have no row yet. */
async function backfillWeek(
	startMs: number,
	signal?: AbortSignal
): Promise<number> {
	const at = new Date(startMs);
	const [closed, have] = await Promise.all([
		GuildContractWeekModel.find({
			closedAt: { $ne: null },
			weekStart: at,
		}).lean<WeekLean[]>(),
		GuildWeekScoreModel.distinct("guildId", { weekStart: at }),
	]);
	const scored = new Set(have.map(String));
	let added = 0;
	for (const week of closed) {
		if (signal?.aborted) {
			break;
		}
		if (scored.has(String(week.guildId))) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one guild at a time keeps the database load flat and honours the abort signal
		await recordGuildWeekScore(week, await pointsOf(week, startMs + WEEK_MS));
		added += 1;
	}
	return added;
}

/** Give every row of the week its place, once no guild's week of it is open. */
async function placeWeek(startMs: number, nowMs: number): Promise<number> {
	const at = new Date(startMs);
	const [open, unplaced] = await Promise.all([
		GuildContractWeekModel.exists({ closedAt: null, weekStart: at }),
		GuildWeekScoreModel.exists({ placedAt: null, weekStart: at }),
	]);
	if (open || !unplaced) {
		return 0;
	}
	const rows = await GuildWeekScoreModel.find({ weekStart: at }, { score: 1 })
		.sort({ score: -1, _id: 1 })
		.lean<{ _id: ObjectId; score: number }[]>();
	const scores = rows.map((r) => r.score);
	const places = placesOf(scores);
	const of = scores.filter((s) => s > 0).length;
	const placedAt = new Date(nowMs);
	await GuildWeekScoreModel.bulkWrite(
		rows.map((row, index) => ({
			updateOne: {
				filter: { _id: row._id },
				update: { $set: { of, place: places[index] ?? null, placedAt } },
			},
		}))
	);
	return rows.length;
}

/**
 * The job (jobs/pkg-guilds.ts, after closing ended weeks): score the closed
 * weeks of the last BACKFILL_WEEKS weeks that have no row, then place each
 * of those weeks once all its guilds are in.
 */
export async function scoreGuildWeeks(
	nowMs = Date.now(),
	signal?: AbortSignal
): Promise<{ placed: number; scored: number }> {
	const last = weekStart(nowMs) - WEEK_MS;
	let placed = 0;
	let scored = 0;
	for (let back = BACKFILL_WEEKS - 1; back >= 0; back -= 1) {
		if (signal?.aborted) {
			break;
		}
		const start = last - back * WEEK_MS;
		// biome-ignore lint/performance/noAwaitInLoops: oldest week first, one at a time
		scored += await backfillWeek(start, signal);
		placed += await placeWeek(start, nowMs);
	}
	return { placed, scored };
}

/**
 * One guild's score of the week starting at `startMs`, or null when it has
 * none (nothing picked, or the week is not closed). Before the week is
 * placed, `place` and `of` are counted from the rows stored so far.
 */
export async function readGuildWeekScore(
	guildId: ObjectId | string,
	startMs: number
): Promise<GuildWeekScoreRead | null> {
	const at = new Date(startMs);
	const row = await GuildWeekScoreModel.findOne({
		guildId: oid(guildId),
		weekStart: at,
	}).lean<ScoreLean>();
	if (!row) {
		return null;
	}
	let { of, place } = row;
	const final = Boolean(row.placedAt);
	if (!final) {
		const [above, scoring] = await Promise.all([
			row.score > 0
				? GuildWeekScoreModel.countDocuments({
						score: { $gt: row.score },
						weekStart: at,
					})
				: 0,
			GuildWeekScoreModel.countDocuments({ score: { $gt: 0 }, weekStart: at }),
		]);
		place = row.score > 0 ? above + 1 : null;
		of = scoring;
	}
	return {
		best: row.best?.userId ? row.best : null,
		counted: row.counted,
		final,
		guildId: row.guildId,
		members: row.members ?? [],
		of: of ?? 0,
		place: place ?? null,
		score: row.score,
		weekStart: row.weekStart,
	};
}

const standingOf = (read: GuildWeekScoreRead): GuildWeekStanding => ({
	counted: read.counted,
	of: read.of,
	place: read.place,
	score: read.score,
	weekStart: iso(read.weekStart.getTime()),
});

/**
 * The results page's part: the closed week starting at `startMs`, the week
 * before it, the best member's card and the viewer's own points.
 */
export async function guildWeekResults(
	guildId: ObjectId | string,
	startMs: number,
	viewerId: string
): Promise<GuildWeekResults> {
	const [week, previous] = await Promise.all([
		readGuildWeekScore(guildId, startMs),
		readGuildWeekScore(guildId, startMs - WEEK_MS),
	]);
	const best = week?.best ?? null;
	const cards = best ? await loadUserCards([best.userId]) : null;
	const mine = (week?.members ?? []).findIndex(
		(m) => String(m.userId) === viewerId
	);
	const own = mine >= 0 ? week?.members[mine] : undefined;
	return {
		best: best
			? {
					player: toPlayer(best.userId, cards?.get(String(best.userId))),
					points: best.points,
				}
			: null,
		previous: previous ? standingOf(previous) : null,
		week: week ? standingOf(week) : null,
		you: own
			? {
					counted: mine < COUNTED_MEMBERS,
					place: mine + 1,
					points: own.points,
				}
			: null,
	};
}
