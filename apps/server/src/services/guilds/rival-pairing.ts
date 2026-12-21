// Guild rival pairing (the job's part, rivals.ts `runGuildRivals`). #1207:
// pairing used to take only guilds that scored in last week's contracts, so
// with one scoring guild of seven nobody was paired on Monday. Now:
// - every guild with members is a candidate; its average is the mean of its
//   stored scores of the RIVAL_AVERAGE_WEEKS weeks before (0 without any)
//   and its active count is last week's scoring members (0 without);
// - pairing waits for last week to be final (`weekFinal`), but never longer
//   than RIVAL_WAIT_MS after Monday 00:00 UTC, so one stuck week cannot leave
//   every guild without a rival;
// - each run pairs the guilds that have no row this week yet (guilds-rules
//   `pairRivals`): the first run of the week pairs everyone, later runs give a
//   guild made mid-week its rival. An odd guild out faces the closest paired
//   guild one way (only its own row is written).
// Rows are written with $setOnInsert on {guildId, weekStart}, so running it
// again (or by hand) never changes a pairing that exists.

import { pairRivals, type RivalCandidate } from "@hype/contracts/guilds-rules";
import { HOUR_MS, WEEK_MS, weekStart } from "@hype/contracts/guilds-week";
import {
	GuildContractWeekModel,
	GuildModel,
	GuildRivalModel,
	GuildWeekScoreModel,
} from "@hype/db";

import { type ObjectId, oid } from "./guards";

/** Weeks of stored scores a pairing averages. */
export const RIVAL_AVERAGE_WEEKS = 4;
/** Longest pairing waits for last week to be final after Monday 00:00 UTC. */
export const RIVAL_WAIT_MS = 6 * HOUR_MS;

export interface Look {
	color: string;
	emblem: string;
	name: string;
	tag: string;
}

type GuildLook = Look & { _id: ObjectId; memberCount?: number };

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

/** May this week (starting `startMs`) be paired at `nowMs`? */
export async function pairingOpen(
	startMs: number,
	nowMs: number
): Promise<boolean> {
	return (
		nowMs >= startMs + RIVAL_WAIT_MS ||
		(await weekFinal(startMs - WEEK_MS, nowMs))
	);
}

type Candidate = RivalCandidate & { look: Look };

/** Every guild with members, with its average and last week's active members. */
export async function candidatesFor(startMs: number): Promise<Candidate[]> {
	const last = startMs - WEEK_MS;
	const [guilds, rows, before] = await Promise.all([
		GuildModel.find(
			{ memberCount: { $gte: 1 } },
			{ color: 1, emblem: 1, memberCount: 1, name: 1, tag: 1 }
		).lean<GuildLook[]>(),
		GuildWeekScoreModel.find(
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
		>(),
		GuildRivalModel.find(
			{ weekStart: new Date(last) },
			{ guildId: 1, rivalId: 1 }
		).lean<{ guildId: ObjectId; rivalId: ObjectId }[]>(),
	]);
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
	const lastRival = new Map(
		before.map((r) => [String(r.guildId), String(r.rivalId)])
	);
	return guilds.map((guild) => {
		const id = String(guild._id);
		const entry = byGuild.get(id);
		const sum = entry?.scores.reduce((a, b) => a + b, 0) ?? 0;
		return {
			active: entry?.active ?? 0,
			average: entry ? Math.round(sum / entry.scores.length) : 0,
			id,
			lastRivalId: lastRival.get(id) ?? null,
			look: {
				color: guild.color,
				emblem: guild.emblem,
				name: guild.name,
				tag: guild.tag,
			},
			members: guild.memberCount ?? 0,
		};
	});
}

/**
 * Give every guild without a rival this week one. Returns the guilds given
 * a rival (rows written); 0 when pairing may not run yet or nobody is left.
 */
export async function matchGuildRivals(nowMs = Date.now()): Promise<number> {
	const start = weekStart(nowMs);
	if (!(await pairingOpen(start, nowMs))) {
		return 0;
	}
	const at = new Date(start);
	const [candidates, have] = await Promise.all([
		candidatesFor(start),
		GuildRivalModel.distinct("guildId", { weekStart: at }),
	]);
	const done = new Set(have.map(String));
	const open = candidates.filter((c) => !done.has(c.id));
	if (open.length === 0) {
		return 0;
	}
	const { extra, pairs } = pairRivals(
		open,
		candidates.filter((c) => done.has(c.id))
	);
	const byId = new Map(candidates.map((c) => [c.id, c]));
	const side = (usId: string, themId: string) => {
		const us = byId.get(usId);
		const them = byId.get(themId);
		if (!(us && them)) {
			return [];
		}
		const filter = { guildId: oid(us.id), weekStart: at };
		const row = {
			...filter,
			ourActive: us.active,
			ourAverage: us.average,
			rival: them.look,
			rivalId: oid(them.id),
			theirActive: them.active,
			theirAverage: them.average,
		};
		return [
			{ updateOne: { filter, update: { $setOnInsert: row }, upsert: true } },
		];
	};
	const writes = [
		...pairs.flatMap(([a, b]) => [...side(a, b), ...side(b, a)]),
		...extra.flatMap(([a, b]) => side(a, b)),
	];
	if (writes.length === 0) {
		return 0;
	}
	const result = await GuildRivalModel.bulkWrite(writes, { ordered: false });
	return result.upsertedCount;
}
