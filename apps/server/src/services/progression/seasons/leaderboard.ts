// Season reads: the season list, the top 100 of a season (live season XP while
// active, the frozen standings after, or one season stat, #472) and the players
// around the viewer (#156). A player's own rank and the profile card are in
// standing.ts. Viewer-independent reads go through the stats `cached()` TTL
// cache like the other leaderboards; the freeze job clears the `seasons:` keys.
import type {
	SeasonAroundResponse,
	SeasonCountriesResponse,
	SeasonCountry,
	SeasonLeaderboardResponse,
	SeasonLeaderboardRow,
	SeasonsResponse,
} from "@hype/contracts/progression";
import {
	SEASON_XP_BOARD,
	type SeasonBoardStat,
	type SeasonStats,
	seasonStatsOf,
} from "@hype/contracts/progression-season-stats";
import {
	mongoose,
	ProfileModel,
	SeasonPlayerModel,
	SeasonStandingModel,
} from "@hype/db";
import { progressInLevel } from "@hype/game-contract";

import { cached } from "../../stats/cache";
import { countryName } from "../../stats/countries";
import {
	addNameTags,
	PLAYER_PROJECTION,
	type ProfileLean,
	playerRef,
} from "../../stats/player-ref";
import { seasonExcludedIds, withoutExcluded } from "./excluded";
import {
	listSeasons,
	type SeasonLean,
	seasonByNumber,
	toSeasonDto,
} from "./seasons";

export const SEASON_TOP = 100;
/** Live boards and ranks: short, XP moves all the time. */
export const LIVE_TTL_MS = 60_000;
/** Frozen standings never change (the freeze job clears the cache anyway). */
export const FROZEN_TTL_MS = 10 * 60_000;

export const frozen = (s: SeasonLean) => s.status === "frozen";
const ttl = (s: SeasonLean) => (frozen(s) ? FROZEN_TTL_MS : LIVE_TTL_MS);

export const toCountry = (
	code: string | null | undefined
): SeasonCountry | null => (code ? { code, name: countryName(code) } : null);

/* --------------------------------- seasons -------------------------------- */

export function seasonsOverview(): Promise<SeasonsResponse> {
	return cached("seasons:list", LIVE_TTL_MS, async () => {
		const items = (await listSeasons()).map(toSeasonDto);
		return { current: items[0] ?? null, items };
	});
}

/* ------------------------------- leaderboard ------------------------------ */

interface RankedRow {
	country?: string;
	rank: number;
	stats: SeasonStats;
	userId: mongoose.Types.ObjectId;
	/** What the board ranks by (the season XP, or the picked stat). */
	value: number;
	xp: number;
}

type Filter = Record<string, unknown>;

/** A `season_players` row as the boards read it. */
interface PlayerDoc {
	_id: mongoose.Types.ObjectId;
	country?: string;
	stats?: unknown;
	userId: mongoose.Types.ObjectId;
	xp: number;
}
const PLAYER_FIELDS = { _id: 1, country: 1, stats: 1, userId: 1, xp: 1 };

/** A `season_standings` row (the frozen XP board). */
interface StandingDoc {
	_id: mongoose.Types.ObjectId;
	country?: string;
	countryRank?: number;
	rank: number;
	userId: mongoose.Types.ObjectId;
	xp: number;
}
const STANDING_FIELDS = {
	_id: 1,
	country: 1,
	countryRank: 1,
	rank: 1,
	userId: 1,
	xp: 1,
};

/**
 * The XP board of a frozen season reads the frozen standings. Every stat
 * board reads `season_players`, also once the season is frozen: the standings
 * keep no stats, and a season's stats stop changing when it ends.
 */
const readsStandings = (season: SeasonLean, stat: SeasonBoardStat) =>
	frozen(season) && stat === SEASON_XP_BOARD;

/** The `season_players` field a board sorts by. */
const boardField = (stat: SeasonBoardStat): string =>
	stat === SEASON_XP_BOARD ? "xp" : `stats.${stat}`;

/**
 * The rows of a live board: the season (and country) with more than 0 of
 * what it ranks by. Rows with season stats but no XP yet are not on the XP
 * board. Each stat has a partial index `{ season, stats.<key> desc, _id }`
 * (packages/db models/seasons.ts) for the sort; a country board filters that
 * on top, which stays cheap at a few thousand rows per season.
 */
const boardFilter = (
	season: number,
	country: string | null,
	stat: SeasonBoardStat
): Filter => ({
	season,
	...(country ? { country } : {}),
	[boardField(stat)]: { $gt: 0 },
});

/** Best first, ties in a fixed order. */
const boardSort = (stat: SeasonBoardStat): [string, 1 | -1][] => [
	[boardField(stat), -1],
	["_id", 1],
];

const boardValue = (
	doc: Pick<PlayerDoc, "xp">,
	stats: SeasonStats,
	stat: SeasonBoardStat
): number => (stat === SEASON_XP_BOARD ? doc.xp : stats[stat]);

/**
 * Competition ranks (ties share the rank) of live board rows read from
 * position `skip`; `firstRank` is the rank of the first one.
 */
function rankRows(
	docs: PlayerDoc[],
	stat: SeasonBoardStat,
	skip: number,
	firstRank: number
): RankedRow[] {
	let rank = firstRank;
	let last = Number.NaN;
	return docs.map((doc, i) => {
		const stats = seasonStatsOf(doc.stats);
		const value = boardValue(doc, stats, stat);
		if (i > 0 && value !== last) {
			rank = skip + i + 1;
		}
		last = value;
		return {
			country: doc.country,
			rank,
			stats,
			userId: doc.userId,
			value,
			xp: doc.xp,
		};
	});
}

/**
 * A live board's filter without the accounts left out of the seasons
 * (./excluded.ts): they are not ranked, so the players below move up.
 */
async function liveFilter(
	season: number,
	country: string | null,
	stat: SeasonBoardStat
): Promise<Filter> {
	return {
		...boardFilter(season, country, stat),
		...withoutExcluded(await seasonExcludedIds()),
	};
}

/** Top rows of a live board (season XP, or any stat of a live or frozen season). */
async function liveTop(
	season: number,
	country: string | null,
	stat: SeasonBoardStat
): Promise<RankedRow[]> {
	const docs = await SeasonPlayerModel.find(
		await liveFilter(season, country, stat),
		PLAYER_FIELDS
	)
		.sort(boardSort(stat))
		.limit(SEASON_TOP)
		.lean<PlayerDoc[]>();
	return rankRows(docs, stat, 0, 1);
}

/** The season stats of these players (frozen standings keep none). */
async function statsOf(
	season: number,
	userIds: mongoose.Types.ObjectId[]
): Promise<Map<string, SeasonStats>> {
	if (userIds.length === 0) {
		return new Map();
	}
	const docs = await SeasonPlayerModel.find(
		{ season, userId: { $in: userIds } },
		{ _id: 0, stats: 1, userId: 1 }
	).lean<{ stats?: unknown; userId: mongoose.Types.ObjectId }[]>();
	return new Map(docs.map((d) => [String(d.userId), seasonStatsOf(d.stats)]));
}

/** Frozen standings rows with their ranks (inside `country` on a country board). */
async function standingRows(
	season: number,
	country: string | null,
	docs: StandingDoc[]
): Promise<RankedRow[]> {
	const stats = await statsOf(
		season,
		docs.map((d) => d.userId)
	);
	return docs.map((d) => ({
		country: d.country,
		rank: country ? (d.countryRank ?? d.rank) : d.rank,
		stats: stats.get(String(d.userId)) ?? seasonStatsOf(undefined),
		userId: d.userId,
		value: d.xp,
		xp: d.xp,
	}));
}

const standingsFilter = (season: number, country: string | null): Filter =>
	country ? { country, season } : { season };

/** The frozen standings' rank field: inside the country on a country board. */
const standingsField = (country: string | null) =>
	country ? "countryRank" : "rank";

/** Top rows of a frozen season's XP board, from the snapshot. */
async function frozenTop(
	season: number,
	country: string | null
): Promise<RankedRow[]> {
	const docs = await SeasonStandingModel.find(
		standingsFilter(season, country),
		STANDING_FIELDS
	)
		.sort([
			[standingsField(country), 1],
			["_id", 1],
		])
		.limit(SEASON_TOP)
		.lean<StandingDoc[]>();
	return await standingRows(season, country, docs);
}

async function withPlayers(rows: RankedRow[]): Promise<SeasonLeaderboardRow[]> {
	const profiles = await ProfileModel.find({
		userId: { $in: rows.map((r) => r.userId) },
	})
		.select(PLAYER_PROJECTION)
		.lean<ProfileLean[]>();
	const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
	const out: SeasonLeaderboardRow[] = [];
	const cards: {
		player: SeasonLeaderboardRow["player"];
		profile: ProfileLean;
	}[] = [];
	for (const r of rows) {
		const p = byUser.get(String(r.userId));
		if (!p) {
			continue; // deleted account
		}
		const row: SeasonLeaderboardRow = {
			country: toCountry(r.country),
			level: progressInLevel(r.xp).level,
			player: playerRef(p),
			rank: r.rank,
			stats: r.stats,
			value: r.value,
			xp: r.xp,
		};
		out.push(row);
		cards.push({ player: row.player, profile: p });
	}
	await addNameTags(cards);
	return out;
}

/**
 * Top 100 of season `number` by `stat` (default: season XP), globally or
 * inside one country (ISO2). A stat board lists only players with more than
 * 0 of it. Null: no such season.
 */
export async function seasonLeaderboard(
	number: number,
	country: string | null,
	stat: SeasonBoardStat = SEASON_XP_BOARD
): Promise<SeasonLeaderboardResponse | null> {
	const season = await seasonByNumber(number);
	if (!season) {
		return null;
	}
	return cached(
		`seasons:lb:${number}:${country ?? ""}:${stat}`,
		ttl(season),
		async () => {
			const rows = readsStandings(season, stat)
				? await frozenTop(number, country)
				: await liveTop(number, country, stat);
			return {
				country: toCountry(country),
				frozen: frozen(season),
				items: await withPlayers(rows),
				season: toSeasonDto(season),
				stat,
			};
		}
	);
}

/** Rows "around you" in all: up to this many above the viewer, the viewer, the rest below. */
export const AROUND_SIZE = 10;
const AROUND_ABOVE = 5;

/** The window of a live board (or a stat board) around one player. */
async function liveAround(
	season: number,
	userId: mongoose.Types.ObjectId,
	country: string | null,
	stat: SeasonBoardStat
): Promise<RankedRow[]> {
	const filter = await liveFilter(season, country, stat);
	// `$eq` next to the filter's `$nin`: a left-out account has no window.
	const left = filter.userId as Filter | undefined;
	const me = await SeasonPlayerModel.findOne(
		{ ...filter, userId: { ...left, $eq: userId } },
		PLAYER_FIELDS
	).lean<PlayerDoc>();
	if (!me) {
		return []; // no row, a 0 value, or another country
	}
	const field = boardField(stat);
	const value = boardValue(me, seasonStatsOf(me.stats), stat);
	const [above, tiedBefore] = await Promise.all([
		SeasonPlayerModel.countDocuments({ ...filter, [field]: { $gt: value } }),
		SeasonPlayerModel.countDocuments({
			...filter,
			_id: { $lt: me._id },
			[field]: value,
		}),
	]);
	const skip = Math.max(0, above + tiedBefore - AROUND_ABOVE);
	const docs = await SeasonPlayerModel.find(filter, PLAYER_FIELDS)
		.sort(boardSort(stat))
		.skip(skip)
		.limit(AROUND_SIZE)
		.lean<PlayerDoc[]>();
	const [first] = docs;
	if (!first) {
		return [];
	}
	const firstValue = boardValue(first, seasonStatsOf(first.stats), stat);
	const firstRank =
		firstValue === value
			? above + 1
			: (await SeasonPlayerModel.countDocuments({
					...filter,
					[field]: { $gt: firstValue },
				})) + 1;
	return rankRows(docs, stat, skip, firstRank);
}

/** The window of a frozen season's XP board around one player (the final ranks). */
async function frozenAround(
	season: number,
	userId: mongoose.Types.ObjectId,
	country: string | null
): Promise<RankedRow[]> {
	const filter = standingsFilter(season, country);
	const me = await SeasonStandingModel.findOne(
		{ ...filter, userId },
		STANDING_FIELDS
	).lean<StandingDoc>();
	const field = standingsField(country);
	const rank = country ? me?.countryRank : me?.rank;
	if (!(me && rank && me.xp > 0)) {
		return [];
	}
	const [before, tiedBefore] = await Promise.all([
		SeasonStandingModel.countDocuments({ ...filter, [field]: { $lt: rank } }),
		SeasonStandingModel.countDocuments({
			...filter,
			_id: { $lt: me._id },
			[field]: rank,
		}),
	]);
	const docs = await SeasonStandingModel.find(filter, STANDING_FIELDS)
		.sort([
			[field, 1],
			["_id", 1],
		])
		.skip(Math.max(0, before + tiedBefore - AROUND_ABOVE))
		.limit(AROUND_SIZE)
		.lean<StandingDoc[]>();
	return await standingRows(season, country, docs);
}

/**
 * The signed-in player and the players ranked around them on a season board
 * (#156): up to 5 above, the player, then the ones below, `AROUND_SIZE` rows
 * in all, ranked like the board (the frozen ranks on a past season's XP
 * board). No rows when the player is not on that board. It depends on the
 * viewer, so it is never cached. Null: no such season.
 */
export async function seasonAround(
	number: number,
	userId: string,
	country: string | null,
	stat: SeasonBoardStat = SEASON_XP_BOARD
): Promise<SeasonAroundResponse | null> {
	const season = await seasonByNumber(number);
	if (!season) {
		return null;
	}
	const user = new mongoose.Types.ObjectId(userId);
	const rows = readsStandings(season, stat)
		? await frozenAround(number, user, country)
		: await liveAround(number, user, country, stat);
	return { items: await withPlayers(rows) };
}

/** Countries with players in season `number`, most players first. */
export async function seasonCountries(
	number: number
): Promise<SeasonCountriesResponse | null> {
	const season = await seasonByNumber(number);
	if (!season) {
		return null;
	}
	return cached(`seasons:countries:${number}`, ttl(season), async () => {
		const model = frozen(season) ? SeasonStandingModel : SeasonPlayerModel;
		// Frozen standings never hold a left-out account.
		const left = frozen(season)
			? {}
			: withoutExcluded(await seasonExcludedIds());
		const groups = await (model as typeof SeasonPlayerModel).aggregate<{
			_id: string;
			players: number;
		}>([
			{ $match: { season: number, ...left } },
			{ $group: { _id: "$country", players: { $sum: 1 } } },
		]);
		const items = groups
			.filter((g) => typeof g._id === "string" && g._id !== "")
			.map((g) => ({
				code: g._id,
				name: countryName(g._id),
				players: g.players,
			}))
			.sort((a, b) => b.players - a.players || a.name.localeCompare(b.name));
		return { items };
	});
}
