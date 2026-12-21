// One player's season standing (live rank, also outside the top 100, or the
// frozen one) and the season card of a profile. The card of a private profile
// is only for its owner and staff (`playerSeasonsFor`).
import type {
	PlayerSeasonsResponse,
	SeasonBadgeDto,
	SeasonBadgeKind,
	SeasonStandingDto,
} from "@hype/contracts/progression";
import {
	mongoose,
	ProfileModel,
	SeasonBadgeModel,
	SeasonPlayerModel,
	SeasonStandingModel,
} from "@hype/db";
import { progressInLevel } from "@hype/game-contract";

import { canViewProfile } from "../../social/profiles";
import type { Viewer } from "../../social/viewer";
import { cached } from "../../stats/cache";
import { seasonExcludedIds, withoutExcluded } from "./excluded";
import { frozen, LIVE_TTL_MS, toCountry } from "./leaderboard";
import { seasonRanksOf } from "./payouts";
import {
	latestSeason,
	type SeasonLean,
	seasonByNumber,
	toSeasonDto,
} from "./seasons";

/**
 * Live rank: players with more XP + 1 (shared by every player with this XP).
 * Accounts left out of the seasons (./excluded.ts) are not counted.
 */
function liveRank(
	season: number,
	xp: number,
	country: string | null,
	excluded: mongoose.Types.ObjectId[]
): Promise<{ countryRank: number | null; rank: number }> {
	return cached(
		`seasons:rank:${season}:${xp}:${country ?? ""}`,
		LIVE_TTL_MS,
		async () => {
			const others = withoutExcluded(excluded);
			const [above, aboveInCountry] = await Promise.all([
				SeasonPlayerModel.countDocuments({
					season,
					xp: { $gt: xp },
					...others,
				}),
				country
					? SeasonPlayerModel.countDocuments({
							country,
							season,
							xp: { $gt: xp },
							...others,
						})
					: Promise.resolve(null),
			]);
			return {
				countryRank: aboveInCountry === null ? null : aboveInCountry + 1,
				rank: above + 1,
			};
		}
	);
}

type PlayerKey = { steamId: string } | { userId: mongoose.Types.ObjectId };

/** A player's standing in `season` (live rank, or the frozen one). Null: no season XP. */
export async function standingOf(
	season: SeasonLean,
	key: PlayerKey
): Promise<SeasonStandingDto | null> {
	if (frozen(season)) {
		const s = await SeasonStandingModel.findOne(
			{ season: season.number, ...key },
			{ country: 1, countryRank: 1, rank: 1, xp: 1 }
		).lean<{
			country?: string;
			countryRank?: number;
			rank: number;
			xp: number;
		}>();
		return s
			? {
					...progressInLevel(s.xp),
					country: toCountry(s.country),
					countryRank: s.countryRank ?? null,
					frozen: true,
					rank: s.rank,
					season: season.number,
					xp: s.xp,
				}
			: null;
	}
	// A row with season stats but no XP yet has no season standing.
	const [row, excluded] = await Promise.all([
		SeasonPlayerModel.findOne(
			{ season: season.number, ...key, xp: { $gt: 0 } },
			{ country: 1, userId: 1, xp: 1 }
		).lean<{
			country?: string;
			userId: mongoose.Types.ObjectId;
			xp: number;
		}>(),
		seasonExcludedIds(),
	]);
	if (!row) {
		return null;
	}
	// Left out of the seasons: level and XP, but no place (rank 0).
	const left = excluded.some((id) => id.equals(row.userId));
	const { countryRank, rank } = left
		? { countryRank: null, rank: 0 }
		: await liveRank(season.number, row.xp, row.country ?? null, excluded);
	return {
		...progressInLevel(row.xp),
		country: toCountry(row.country),
		countryRank,
		frozen: false,
		rank,
		season: season.number,
		xp: row.xp,
	};
}

/** The season `number` (default: latest) and the signed-in player's standing in it. */
export async function mySeason(
	userId: string,
	number?: number
): Promise<{ season: SeasonLean | null; standing: SeasonStandingDto | null }> {
	const season =
		number === undefined ? await latestSeason() : await seasonByNumber(number);
	if (!season) {
		return { season: null, standing: null };
	}
	return {
		season,
		standing: await standingOf(season, {
			userId: new mongoose.Types.ObjectId(userId),
		}),
	};
}

const toBadgeDto = (b: {
	createdAt?: Date;
	kind: SeasonBadgeKind;
	label: string;
	season: number;
}): SeasonBadgeDto => ({
	awardedAt: (b.createdAt ?? new Date(0)).toISOString(),
	kind: b.kind,
	label: b.label,
	season: b.season,
});

/** How many past seasons the profile card lists. */
export const PROFILE_HISTORY = 12;

/** Profile card: current season level and rank, past standings and badges. */
export function playerSeasons(steamId: string): Promise<PlayerSeasonsResponse> {
	return cached(`seasons:player:${steamId}`, LIVE_TTL_MS, async () => {
		const [season, badges, history, ranks] = await Promise.all([
			latestSeason(),
			SeasonBadgeModel.find(
				{ steamId },
				{ createdAt: 1, kind: 1, label: 1, season: 1 }
			)
				.sort({ season: -1 })
				.limit(PROFILE_HISTORY * 2)
				.lean<
					{
						createdAt?: Date;
						kind: SeasonBadgeKind;
						label: string;
						season: number;
					}[]
				>(),
			SeasonStandingModel.find(
				{ steamId },
				{ country: 1, countryRank: 1, rank: 1, season: 1, xp: 1 }
			)
				.sort({ season: -1 })
				.limit(PROFILE_HISTORY)
				.lean<
					{
						country?: string;
						countryRank?: number;
						rank: number;
						season: number;
						xp: number;
					}[]
				>(),
			seasonRanksOf(steamId),
		]);
		return {
			badges: badges.map(toBadgeDto),
			current: season
				? {
						season: toSeasonDto(season),
						standing: frozen(season)
							? null
							: await standingOf(season, { steamId }),
					}
				: null,
			history: history.map((s) => ({
				...progressInLevel(s.xp),
				country: toCountry(s.country),
				countryRank: s.countryRank ?? null,
				frozen: true,
				rank: s.rank,
				season: s.season,
				xp: s.xp,
			})),
			ranks,
		};
	});
}

/**
 * The profile card as `viewer` (null: signed out) may see it. A private
 * profile hides its season level, history and badges under the rule of the
 * profile read (`canViewProfile`: the owner and staff still see them). Anyone
 * else gets what a player without season data gets: the current season with
 * no standing, no history, no badges.
 * `shared` is false when the answer depends on the viewer: it must never be
 * cached publicly.
 */
export async function playerSeasonsFor(
	steamId: string,
	viewer: Viewer | null
): Promise<{ body: PlayerSeasonsResponse; shared: boolean }> {
	const profile = await ProfileModel.findOne({ steamId })
		.select({ "settings.privateProfile": 1, userId: 1 })
		.lean<{
			settings?: { privateProfile?: boolean } | null;
			userId: mongoose.Types.ObjectId;
		}>();
	// No profile, or one everybody may view: the same answer for every viewer.
	if (!profile || canViewProfile(profile, null)) {
		return { body: await playerSeasons(steamId), shared: true };
	}
	if (canViewProfile(profile, viewer)) {
		return { body: await playerSeasons(steamId), shared: false };
	}
	const season = await latestSeason();
	return {
		body: {
			badges: [],
			current: season ? { season: toSeasonDto(season), standing: null } : null,
			history: [],
			ranks: [],
		},
		shared: false,
	};
}
