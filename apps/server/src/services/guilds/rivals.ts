// Guild rivals and trophies. Looks only: nothing here pays guild XP,
// credits or items (RIVAL_WIN_XP and PODIUM_XP are not paid).
// - Pairing (`matchGuildRivals`): once last week is final for every guild
//   (`weekFinal`), the guilds that scored in it are paired for this week with
//   guilds-rules `pairRivals`. Active members are last week's members who
//   scored; the average is the mean of the guild's stored scores of the
//   RIVAL_AVERAGE_WEEKS weeks before (weeks without a row are left out);
//   last week's rival is not picked again. Each pair is two guild_rivals
//   rows, written with $setOnInsert. Disbanded guilds are left out.
// - Settling (`settleGuildRivals`): once a rival week is final, each row gets
//   both scores (0 without a score row) and `won` (a draw wins nothing).
// - The HQ card reads this week's row and both guilds' running scores; last
//   week's results read the settled row.
// - Trophies come from what is stored: a placed week in the top three, a
//   closed week's picked contract at gold, a won rivalry.

import type {
	GuildFlagDto,
	GuildRivalResult,
	GuildRivalTrophies,
	GuildTrophy,
} from "@hype/contracts/guild-rivals";
import {
	pairRivals,
	type RivalCandidate,
	weekScore,
} from "@hype/contracts/guilds-rules";
import { WEEK_MS, weekNumber, weekStart } from "@hype/contracts/guilds-week";
import {
	GuildContractWeekModel,
	GuildModel,
	GuildRivalModel,
	GuildWeekScoreModel,
} from "@hype/db";

import { iso, pointsOf, type WeekLean, weekRow } from "./contract-bars";
import { loadGuildByTag, type ObjectId, oid, requireMember } from "./guards";
import { memberPointsOf } from "./week-scores";

/** Weeks of stored scores a pairing averages. */
export const RIVAL_AVERAGE_WEEKS = 4;
/** Unsettled rows read per job run. */
const SETTLE_BATCH = 2000;
/** Trophies of each kind read for one guild. */
const TROPHIES_MAX = 60;

interface Look {
	color: string;
	emblem: string;
	name: string;
	tag: string;
}

interface RivalLean {
	_id: ObjectId;
	guildId: ObjectId;
	ourActive: number;
	ourAverage: number;
	ourScore?: number | null;
	rival: Look;
	rivalId: ObjectId;
	settledAt?: Date | null;
	theirActive: number;
	theirAverage: number;
	theirScore?: number | null;
	weekStart: Date;
	won?: boolean | null;
}

type GuildLook = Look & { _id: ObjectId; memberCount?: number };

const LOOK = { color: 1, emblem: 1, memberCount: 1, name: 1, tag: 1 };

const flagOf = (id: ObjectId, look: Look): GuildFlagDto => ({
	color: look.color,
	emblem: look.emblem,
	id: String(id),
	name: look.name,
	tag: look.tag,
});

/**
 * Is the week of `startMs` over and final for every guild: no guild's
 * contract week of it still open, and every score row of it placed?
 */
export async function weekFinal(
	startMs: number,
	nowMs: number
): Promise<boolean> {
	if (startMs + WEEK_MS > nowMs) {
		return false;
	}
	const at = new Date(startMs);
	const [open, unplaced] = await Promise.all([
		GuildContractWeekModel.exists({ closedAt: null, weekStart: at }),
		GuildWeekScoreModel.exists({ placedAt: null, weekStart: at }),
	]);
	return !(open || unplaced);
}

/** Stored scores of one week, by guild id (guilds without a row are absent). */
async function scoresOf(
	startMs: number,
	guildIds: ObjectId[]
): Promise<Map<string, number>> {
	const rows = await GuildWeekScoreModel.find(
		{ guildId: { $in: guildIds }, weekStart: new Date(startMs) },
		{ guildId: 1, score: 1 }
	).lean<{ guildId: ObjectId; score: number }[]>();
	return new Map(rows.map((r) => [String(r.guildId), r.score]));
}

type Candidate = RivalCandidate & { look: Look };

/** Guilds that scored in the week before `startMs`, with their averages. */
async function candidatesFor(startMs: number): Promise<Candidate[]> {
	const last = startMs - WEEK_MS;
	const rows = await GuildWeekScoreModel.find(
		{
			weekStart: {
				$gte: new Date(startMs - RIVAL_AVERAGE_WEEKS * WEEK_MS),
				$lt: new Date(startMs),
			},
		},
		{ guildId: 1, "members.points": 1, score: 1, weekStart: 1 }
	).lean<
		{
			guildId: ObjectId;
			members?: unknown[];
			score: number;
			weekStart: Date;
		}[]
	>();
	const byGuild = new Map<string, { active: number; scores: number[] }>();
	for (const row of rows) {
		const id = String(row.guildId);
		const entry = byGuild.get(id) ?? { active: 0, scores: [] };
		entry.scores.push(row.score);
		if (row.weekStart.getTime() === last) {
			entry.active = row.members?.length ?? 0;
		}
		byGuild.set(id, entry);
	}
	const ids = [...byGuild]
		.filter(([, entry]) => entry.active > 0)
		.map(([id]) => oid(id));
	if (ids.length < 2) {
		return [];
	}
	const [guilds, before] = await Promise.all([
		GuildModel.find({ _id: { $in: ids } }, LOOK).lean<GuildLook[]>(),
		GuildRivalModel.find(
			{ guildId: { $in: ids }, weekStart: new Date(last) },
			{ guildId: 1, rivalId: 1 }
		).lean<{ guildId: ObjectId; rivalId: ObjectId }[]>(),
	]);
	const lastRival = new Map(
		before.map((r) => [String(r.guildId), String(r.rivalId)])
	);
	return guilds.flatMap((guild) => {
		const id = String(guild._id);
		const entry = byGuild.get(id);
		if (!entry) {
			return [];
		}
		const sum = entry.scores.reduce((a, b) => a + b, 0);
		return [
			{
				active: entry.active,
				average: Math.round(sum / entry.scores.length),
				id,
				lastRivalId: lastRival.get(id) ?? null,
				look: {
					color: guild.color,
					emblem: guild.emblem,
					name: guild.name,
					tag: guild.tag,
				},
			},
		];
	});
}

/**
 * Pair this week's rivals once last week is final. Returns the pairs made;
 * 0 when last week is not final yet or this week is already paired.
 */
export async function matchGuildRivals(nowMs = Date.now()): Promise<number> {
	const start = weekStart(nowMs);
	const at = new Date(start);
	if (
		!(await weekFinal(start - WEEK_MS, nowMs)) ||
		(await GuildRivalModel.exists({ weekStart: at }))
	) {
		return 0;
	}
	const candidates = await candidatesFor(start);
	const { pairs } = pairRivals(candidates);
	const byId = new Map(candidates.map((c) => [c.id, c]));
	const side = (us: Candidate, them: Candidate) => ({
		updateOne: {
			filter: { guildId: oid(us.id), weekStart: at },
			update: {
				$setOnInsert: {
					guildId: oid(us.id),
					ourActive: us.active,
					ourAverage: us.average,
					rival: them.look,
					rivalId: oid(them.id),
					theirActive: them.active,
					theirAverage: them.average,
					weekStart: at,
				},
			},
			upsert: true,
		},
	});
	const writes = pairs.flatMap(([a, b]) => {
		const one = byId.get(a);
		const two = byId.get(b);
		return one && two ? [side(one, two), side(two, one)] : [];
	});
	if (writes.length > 0) {
		await GuildRivalModel.bulkWrite(writes);
	}
	return writes.length / 2;
}

/** Settle the rows of one rival week once it is final; returns rows written. */
async function settleWeek(
	startMs: number,
	rows: RivalLean[],
	nowMs: number
): Promise<number> {
	if (!(await weekFinal(startMs, nowMs))) {
		return 0;
	}
	const scores = await scoresOf(
		startMs,
		rows.flatMap((r) => [r.guildId, r.rivalId])
	);
	const at = new Date(nowMs);
	await GuildRivalModel.bulkWrite(
		rows.map((row) => {
			const ours = scores.get(String(row.guildId)) ?? 0;
			const theirs = scores.get(String(row.rivalId)) ?? 0;
			return {
				updateOne: {
					filter: { _id: row._id, settledAt: null },
					update: {
						$set: {
							ourScore: ours,
							settledAt: at,
							theirScore: theirs,
							won: ours > theirs,
						},
					},
				},
			};
		})
	);
	return rows.length;
}

/** Write both scores and the winner of every rival week that is final. */
export async function settleGuildRivals(nowMs = Date.now()): Promise<number> {
	const open = await GuildRivalModel.find(
		{ settledAt: null, weekStart: { $lt: new Date(weekStart(nowMs)) } },
		{ guildId: 1, rivalId: 1, weekStart: 1 }
	)
		.limit(SETTLE_BATCH)
		.lean<RivalLean[]>();
	const weeks = [...new Set(open.map((r) => r.weekStart.getTime()))];
	let settled = 0;
	for (const ms of weeks) {
		const rows = open.filter((r) => r.weekStart.getTime() === ms);
		// biome-ignore lint/performance/noAwaitInLoops: one week at a time keeps the database load flat
		settled += await settleWeek(ms, rows, nowMs);
	}
	return settled;
}

/** The job's part (jobs/pkg-guilds.ts): settle ended rivalries, then pair this week. */
export async function runGuildRivals(
	nowMs = Date.now()
): Promise<{ matched: number; settled: number }> {
	const settled = await settleGuildRivals(nowMs);
	const matched = await matchGuildRivals(nowMs);
	return { matched, settled };
}

/** A guild's score of this week so far, counted as the week's close will. */
async function runningScore(
	guildId: ObjectId,
	startMs: number,
	nowMs: number
): Promise<number> {
	const week: WeekLean | null = await weekRow(guildId, startMs);
	if (!week) {
		return 0;
	}
	const members = memberPointsOf(week, await pointsOf(week, nowMs));
	return weekScore(members.map((m) => m.points)).score;
}

/** The rival's flag now; null once it is gone (callers use the paired snapshot). */
async function rivalLook(row: RivalLean): Promise<GuildLook | null> {
	return await GuildModel.findById(row.rivalId, LOOK).lean<GuildLook>();
}

/** Last week's rivalry of a guild for its results page; null without one. */
export async function guildRivalResult(
	guildId: ObjectId,
	startMs: number
): Promise<GuildRivalResult | null> {
	const row = await GuildRivalModel.findOne({
		guildId,
		weekStart: new Date(startMs),
	}).lean<RivalLean>();
	if (!row) {
		return null;
	}
	const [now, scores] = await Promise.all([
		rivalLook(row),
		row.settledAt ? null : scoresOf(startMs, [row.guildId, row.rivalId]),
	]);
	return {
		guild: flagOf(row.rivalId, now ?? row.rival),
		ourScore: scores?.get(String(row.guildId)) ?? row.ourScore ?? 0,
		theirScore: scores?.get(String(row.rivalId)) ?? row.theirScore ?? 0,
	};
}

const KIND_ORDER: GuildTrophy["kind"][] = [
	"week-1",
	"week-2",
	"week-3",
	"rival-cup",
	"gold-contract",
];

const trophy = (
	kind: GuildTrophy["kind"],
	startMs: number,
	extra: Partial<Pick<GuildTrophy, "contract" | "of" | "rivalTag">> & {
		key?: string;
	} = {}
): GuildTrophy => ({
	contract: extra.contract ?? null,
	id: `${kind}-${startMs}${extra.key ? `-${extra.key}` : ""}`,
	kind,
	of: extra.of ?? null,
	rivalTag: extra.rivalTag ?? null,
	weekStart: iso(startMs),
	wonAt: iso(startMs + WEEK_MS),
});

/** One trophy per picked contract of a closed week that reached gold. */
function goldTrophies(row: WeekLean): GuildTrophy[] {
	const names = new Map(row.picks.map((p) => [String(p.contractId), p.name]));
	return row.results
		.filter((r) => r.medal === "gold")
		.map((r) =>
			trophy("gold-contract", row.weekStart.getTime(), {
				contract: names.get(String(r.contractId)) ?? null,
				key: String(r.contractId),
			})
		);
}

/**
 * What a guild has won, newest first: top three weeks (once placed), picked
 * contracts closed at gold, won rivalries. `onlyWeekMs` keeps one week.
 */
export async function guildTrophies(
	guildId: ObjectId,
	onlyWeekMs?: number
): Promise<GuildTrophy[]> {
	const week =
		onlyWeekMs === undefined ? {} : { weekStart: new Date(onlyWeekMs) };
	const newest = { weekStart: -1 as const };
	const placed = { $gte: 1, $lte: 3 };
	const [podium, gold, cups] = await Promise.all([
		GuildWeekScoreModel.find(
			{ guildId, place: placed, placedAt: { $ne: null }, ...week },
			{ of: 1, place: 1, weekStart: 1 }
		)
			.sort(newest)
			.limit(TROPHIES_MAX)
			.lean<{ of?: number; place: number; weekStart: Date }[]>(),
		GuildContractWeekModel.find(
			{ closedAt: { $ne: null }, guildId, "results.medal": "gold", ...week },
			{ picks: 1, results: 1, weekStart: 1 }
		)
			.sort(newest)
			.limit(TROPHIES_MAX)
			.lean<WeekLean[]>(),
		GuildRivalModel.find(
			{ guildId, won: true, ...week },
			{ rival: 1, weekStart: 1 }
		)
			.sort(newest)
			.limit(TROPHIES_MAX)
			.lean<RivalLean[]>(),
	]);
	const all: GuildTrophy[] = [
		...podium.map((row) => {
			const kind = `week-${row.place}` as GuildTrophy["kind"];
			return trophy(kind, row.weekStart.getTime(), { of: row.of ?? null });
		}),
		...gold.flatMap((row) => goldTrophies(row)),
		...cups.map((row) => {
			const at = row.weekStart.getTime();
			return trophy("rival-cup", at, { rivalTag: row.rival.tag });
		}),
	];
	return all.sort(
		(a, b) =>
			b.weekStart.localeCompare(a.weekStart) ||
			KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
	);
}

/**
 * GET /:tag/rival-trophies (members): this week's rival with both running
 * scores, whether this week is paired yet, and the trophy shelf.
 */
export async function guildRivalTrophies(
	tag: string,
	viewerId: string,
	nowMs = Date.now()
): Promise<GuildRivalTrophies> {
	const guild = await loadGuildByTag(tag);
	await requireMember(guild, viewerId);
	const start = weekStart(nowMs);
	const [row, trophies] = await Promise.all([
		GuildRivalModel.findOne({
			guildId: guild._id,
			weekStart: new Date(start),
		}).lean<RivalLean>(),
		guildTrophies(guild._id),
	]);
	const week = {
		endsAt: iso(start + WEEK_MS),
		number: weekNumber(start),
		startsAt: iso(start),
	};
	if (!row) {
		return {
			matched: await weekFinal(start - WEEK_MS, nowMs),
			rival: null,
			trophies,
			week,
		};
	}
	const [now, ourScore, theirScore] = await Promise.all([
		rivalLook(row),
		runningScore(row.guildId, start, nowMs),
		runningScore(row.rivalId, start, nowMs),
	]);
	return {
		matched: true,
		rival: {
			guild: flagOf(row.rivalId, now ?? row.rival),
			matchedOn: {
				ourActive: row.ourActive,
				ourAverage: row.ourAverage,
				theirActive: row.theirActive,
				theirAverage: row.theirAverage,
			},
			memberCount: now?.memberCount ?? 0,
			ourScore,
			theirScore,
		},
		trophies,
		week,
	};
}
