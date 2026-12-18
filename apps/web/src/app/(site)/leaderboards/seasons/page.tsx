import type {
	MySeasonResponse,
	PlayerSeasonsResponse,
	SeasonBadgeKind,
	SeasonCountriesResponse,
	SeasonDto,
	SeasonLeaderboardResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import type { Metadata } from "next";

import {
	ScopeSwitch,
	SeasonPicker,
	SeasonTable,
} from "@/components/progression/seasons";
import { LevelUpWatch } from "@/components/seasons/level-up";
import { LevelMetals, SeasonBadges } from "@/components/seasons/season-badges";
import { SeasonHero } from "@/components/seasons/season-hero";
import { SeasonPodium } from "@/components/seasons/season-podium";
import { SeasonRewards } from "@/components/seasons/season-rewards";
import { seasonTheme } from "@/components/seasons/season-theme";
import { PageHeader } from "@/components/site/page-header";
import { apiGetOrNull, apiGetPublic, apiGetPublicOrNull } from "@/lib/api";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	description:
		"Monthly seasons: season XP from every XP you earn, season levels, the top 100, the rewards each place earns and past seasons' final standings.",
	title: "Seasons",
};

const ISO2_RE = /^[A-Za-z]{2}$/;
/** Places that stand on the podium; the table carries on from there. */
const PODIUM_PLACES = 3;
const NUMBER_RE = /^\d{1,6}$/;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** `?season=` names one that exists, else the running one. */
function pickSeason(
	items: SeasonDto[],
	current: SeasonDto,
	requested: string | undefined
): SeasonDto {
	if (!(requested && NUMBER_RE.test(requested))) {
		return current;
	}
	return items.find((s) => s.number === Number(requested)) ?? current;
}

/** `?country=` as an ISO code, or null for the whole world. */
function pickCountry(requested: string | undefined): string | null {
	return requested && ISO2_RE.test(requested) ? requested.toUpperCase() : null;
}

/**
 * Season history: a paid season's final top 100 show their rank badges (not
 * on a country board, whose places differ from the paid ones).
 */
function historyBadges(
	season: SeasonDto,
	country: string | null
): SeasonDto | null {
	return season.status === "frozen" && season.rewardsPaidAt && country === null
		? season
		: null;
}

/** The badge kinds a player was given for one season. */
function earnedIn(
	profile: PlayerSeasonsResponse | null,
	season: number
): ReadonlySet<SeasonBadgeKind> {
	const badges = profile?.badges ?? [];
	return new Set(badges.filter((b) => b.season === season).map((b) => b.kind));
}

export default async function SeasonsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const query = await searchParams;
	const overview = await apiGetPublic<SeasonsResponse>(
		"/api/progression/seasons"
	);
	const { current } = overview;
	if (!current) {
		return (
			<>
				<PageHeader
					description="Season XP, season levels and season leaderboards."
					title="Seasons"
				/>
				<p className="rounded-xl border border-dashed px-4 py-10 text-center text-muted-foreground text-sm">
					No season is running right now.
				</p>
			</>
		);
	}
	const season = pickSeason(overview.items, current, one(query.season));
	const country = pickCountry(one(query.country));

	const me = await getMe();
	const frozen = season.status === "frozen";
	const [board, countries, mine, profile] = await Promise.all([
		apiGetPublicOrNull<SeasonLeaderboardResponse>(
			`/api/progression/seasons/${season.number}/leaderboard`,
			country ? { country } : {}
		),
		apiGetPublicOrNull<SeasonCountriesResponse>(
			`/api/progression/seasons/${season.number}/countries`
		),
		me
			? apiGetOrNull<MySeasonResponse>("/api/progression/seasons/me", {
					season: season.number,
				})
			: null,
		// The viewer's badges and paid places (rank badges), from every season.
		me
			? apiGetOrNull<PlayerSeasonsResponse>(
					`/api/progression/seasons/players/${me.user.steamId}`
				)
			: null,
	]);
	const rows = board?.items ?? [];
	const countryItems = countries?.items ?? [];
	const myCountry = mine?.standing?.country?.code ?? null;
	const defaultCountry =
		myCountry && countryItems.some((c) => c.code === myCountry)
			? myCountry
			: null;

	return (
		<div className="space-y-10">
			<SeasonHero
				season={season}
				signedIn={me !== null}
				standing={mine?.standing ?? null}
			/>
			{me?.user.steamId && mine?.standing && !frozen ? (
				<LevelUpWatch
					level={mine.standing.level}
					player={me.user.steamId}
					season={season.number}
				/>
			) : null}
			<section aria-labelledby="season-board" className="min-w-0 space-y-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="font-bold text-lg" id="season-board">
						{frozen ? "Final standings" : "Leaderboard"}
					</h2>
					<div className="flex flex-wrap items-center gap-2">
						<ScopeSwitch
							countries={countryItems}
							country={country}
							defaultCountry={defaultCountry}
						/>
						{overview.items.length > 1 ? (
							<SeasonPicker seasons={overview.items} value={season.number} />
						) : null}
					</div>
				</div>
				<SeasonPodium accent={seasonTheme(season).color} rows={rows} />
				{/* A board that ends on the podium needs no table; an empty one
				    still says so. */}
				{rows.length === 0 || rows.length > PODIUM_PLACES ? (
					<SeasonTable
						badges={historyBadges(season, country)}
						country={country !== null}
						highlight={me?.user.steamId ?? null}
						rows={rows.slice(PODIUM_PLACES)}
					/>
				) : null}
			</section>
			<SeasonRewards
				mine={mine?.standing ?? null}
				paid={
					profile?.ranks.find((r) => r.season.number === season.number) ?? null
				}
				season={season}
				signedIn={me !== null}
			/>
			<SeasonBadges earned={earnedIn(profile, season.number)} season={season} />
			<LevelMetals />
		</div>
	);
}
