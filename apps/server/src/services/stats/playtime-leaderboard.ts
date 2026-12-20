// Time played board (#161): players ranked by the seconds they spent on the
// game servers, this week or all time. Shared by the site board
// (GET /api/stats/leaderboards/playtime) and the in-game `!toptime` read
// (services/game/players-chat/reads.ts).
//
// - week: the last 7 UTC days including today, summed from the
//   `GamePlaytimeDay` buckets (`game_playtime_days`, kept 40 days).
// - all: `ServerPlaytime.total` (`server_playtimes`, legacy `mostactive`).
//
// Order: more seconds first, then the lower steamId. Ranks run 1..n in that
// order (players tied on seconds still get their own rank). Players with no
// seconds are not on the board. Like the XP board, nobody is hidden.
import type { PlaytimeRow } from "@hype/contracts/stats";
import {
	GamePlaytimeDayModel,
	ProfileModel,
	ServerPlaytimeModel,
} from "@hype/db";

import { daysBefore } from "../game/players-chat/util";
import { cached } from "./cache";
import {
	addNameTags,
	PLAYER_PROJECTION,
	type ProfileLean,
	playerRef,
} from "./player-ref";

export type PlaytimePeriod = "all" | "week";

export interface PlaytimeRankRow {
	rank: number;
	seconds: number;
	steamId: string;
}

/** Every ranking read is shared by all callers for this long. */
export const PLAYTIME_CACHE_MS = 60_000;
/** "This week": today plus the 6 UTC days before it. */
export const WEEK_DAYS = 7;

interface Played {
	seconds: number;
	steamId: string;
}

/** Board order: more seconds first, then the lower steamId (as Mongo sorts strings). */
export function byPlaytime(a: Played, b: Played): number {
	if (a.seconds !== b.seconds) {
		return b.seconds - a.seconds;
	}
	if (a.steamId === b.steamId) {
		return 0;
	}
	return a.steamId < b.steamId ? -1 : 1;
}

/** The first UTC day of "this week" at `now`. */
export const weekStart = (now: Date): string => daysBefore(now, WEEK_DAYS - 1);

/**
 * Everyone who played in the last 7 UTC days, in board order. One pass over
 * the week's day buckets (at most 7 per player; the collection only keeps 40
 * days), shared for a minute.
 */
function weekBoard(now: Date): Promise<Played[]> {
	const from = weekStart(now);
	return cached(`playtime:week:${from}`, PLAYTIME_CACHE_MS, async () => {
		const rows = await GamePlaytimeDayModel.aggregate<{
			_id: string;
			seconds: number;
		}>([
			{ $match: { day: { $gte: from } } },
			{ $group: { _id: "$steamId", seconds: { $sum: "$total" } } },
			{ $match: { seconds: { $gt: 0 } } },
		]);
		return rows
			.map((r) => ({ seconds: r.seconds, steamId: r._id }))
			.sort(byPlaytime);
	});
}

/**
 * Places `skip`..`skip + count - 1` of the all-time board. Reads the {total}
 * index: the top `skip + count` rows, plus every row tied with the last of
 * them on seconds, so the steamId order of a tie is exact.
 */
async function allTimeSlice(skip: number, count: number): Promise<Played[]> {
	const want = skip + count;
	const top = await ServerPlaytimeModel.find(
		{ total: { $gt: 0 } },
		{ _id: 0, steamId: 1, total: 1 }
	)
		.sort({ total: -1 })
		.limit(want)
		.lean<{ steamId: string; total: number }[]>();
	const last = top.at(-1);
	let rows = top;
	if (last && top.length === want) {
		const tied = await ServerPlaytimeModel.find(
			{ total: last.total },
			{ _id: 0, steamId: 1, total: 1 }
		).lean<{ steamId: string; total: number }[]>();
		rows = [...top.filter((r) => r.total > last.total), ...tied];
	}
	return rows
		.map((r) => ({ seconds: r.total, steamId: r.steamId }))
		.sort(byPlaytime)
		.slice(skip, want);
}

/** Numbers a slice that starts at place `skip` (0-based) of the board. */
export const rankFrom = (rows: Played[], skip: number): PlaytimeRankRow[] =>
	rows.map((r, i) => ({
		rank: skip + i + 1,
		seconds: r.seconds,
		steamId: r.steamId,
	}));

/** Ranked by seconds desc then steamId asc; competition ranks not needed (1..n); cached 60 s per (period, skip, limit). */
export function playtimeRanking(
	period: PlaytimePeriod,
	skip: number,
	limit: number
): Promise<{ hasMore: boolean; rows: PlaytimeRankRow[] }> {
	const now = new Date();
	const key = period === "week" ? `week:${weekStart(now)}` : "all";
	return cached(
		`playtime:rank:${key}:${skip}:${limit}`,
		PLAYTIME_CACHE_MS,
		async () => {
			// One row more than asked tells whether there is a next page.
			const rows =
				period === "week"
					? (await weekBoard(now)).slice(skip, skip + limit + 1)
					: await allTimeSlice(skip, limit + 1);
			return {
				hasMore: rows.length > limit,
				rows: rankFrom(rows.slice(0, limit), skip),
			};
		}
	);
}

/**
 * The 0-based place of a player on the board, `null` when they have no
 * seconds in the period. All time counts the players ahead on the {total}
 * index (more seconds, or as many and a lower steamId).
 */
export async function playtimePlace(
	period: PlaytimePeriod,
	steamId: string
): Promise<number | null> {
	if (period === "week") {
		const board = await weekBoard(new Date());
		const place = board.findIndex((r) => r.steamId === steamId);
		return place < 0 ? null : place;
	}
	const mine = await ServerPlaytimeModel.findOne(
		{ steamId },
		{ _id: 0, total: 1 }
	).lean<{ total?: number }>();
	const seconds = mine?.total ?? 0;
	if (seconds <= 0) {
		return null;
	}
	const [more, tiedBefore] = await Promise.all([
		ServerPlaytimeModel.countDocuments({ total: { $gt: seconds } }),
		ServerPlaytimeModel.countDocuments({
			steamId: { $lt: steamId },
			total: seconds,
		}),
	]);
	return more + tiedBefore;
}

/** Rows shown above the player in an "around you" window. */
export const AROUND_ABOVE = 5;
/** Rows in an "around you" window, the player included. */
export const AROUND_SIZE = 10;

/** Where an "around you" window starts for a player at `place` (0-based). */
export const aroundStart = (place: number): number =>
	Math.max(0, place - AROUND_ABOVE);

/**
 * The window of the board around a player: up to 5 places above them, the
 * player, the rest below (10 rows, fewer at the bottom). Empty when they have
 * not played in the period.
 */
export async function playtimeAround(
	period: PlaytimePeriod,
	steamId: string
): Promise<PlaytimeRankRow[]> {
	const place = await playtimePlace(period, steamId);
	if (place === null) {
		return [];
	}
	const { rows } = await playtimeRanking(
		period,
		aroundStart(place),
		AROUND_SIZE
	);
	return rows;
}

/**
 * Site rows of a ranking: the player card of everyone with a profile, `null`
 * for a SteamID the site has no profile for (a legacy all-time row).
 */
export async function playtimeRows(
	rows: PlaytimeRankRow[]
): Promise<PlaytimeRow[]> {
	const profiles = await ProfileModel.find({
		steamId: { $in: rows.map((r) => r.steamId) },
	})
		.select(PLAYER_PROJECTION)
		.lean<ProfileLean[]>();
	const bySteamId = new Map(profiles.map((p) => [p.steamId, p]));
	const out = rows.map((r): PlaytimeRow => {
		const profile = bySteamId.get(r.steamId);
		return {
			player: profile ? playerRef(profile) : null,
			rank: r.rank,
			seconds: r.seconds,
			steamId: r.steamId,
		};
	});
	const cards = out.flatMap((r) =>
		r.player ? [{ player: r.player, profile: bySteamId.get(r.steamId) }] : []
	);
	await addNameTags(cards);
	return out;
}

/** The site board: the top `limit` of the period with player cards. */
export async function playtimeLeaderboard(
	period: PlaytimePeriod,
	limit: number
): Promise<PlaytimeRow[]> {
	const { rows } = await playtimeRanking(period, 0, limit);
	return await playtimeRows(rows);
}
