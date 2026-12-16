import type {
	MySeasonResponse,
	PlayerSeasonsResponse,
	SeasonCountriesResponse,
	SeasonLeaderboardResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import type { Metadata } from "next";

import {
	ScopeSwitch,
	SeasonPicker,
	SeasonTable,
} from "@/components/progression/seasons";
import { LevelMetals, SeasonBadges } from "@/components/seasons/season-badges";
import { SeasonHero } from "@/components/seasons/season-hero";
import { SeasonPodium } from "@/components/seasons/season-podium";
import { seasonTheme } from "@/components/seasons/season-theme";
import { PageHeader } from "@/components/site/page-header";
import { apiGetOrNull, apiGetPublic, apiGetPublicOrNull } from "@/lib/api";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	description:
		"Monthly seasons: season XP from every XP you earn, season levels, the top 100 and past seasons' final standings.",
	title: "Seasons",
};

const ISO2_RE = /^[A-Za-z]{2}$/;
/** Places that stand on the podium; the table carries on from there. */
const PODIUM_PLACES = 3;
const NUMBER_RE = /^\d{1,6}$/;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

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
	const requested = one(query.season);
	const season =
		(requested && NUMBER_RE.test(requested)
			? overview.items.find((s) => s.number === Number(requested))
			: undefined) ?? current;
	const rawCountry = one(query.country);
	const country =
		rawCountry && ISO2_RE.test(rawCountry) ? rawCountry.toUpperCase() : null;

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
		// Badges are handed out when a season ends, so only a past one has any.
		me && frozen
			? apiGetOrNull<PlayerSeasonsResponse>(
					`/api/progression/seasons/players/${me.user.steamId}`
				)
			: null,
	]);
	const rows = board?.items ?? [];
	const earned = new Set(
		(profile?.badges ?? [])
			.filter((b) => b.season === season.number)
			.map((b) => b.kind)
	);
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
						country={country !== null}
						highlight={me?.user.steamId ?? null}
						rows={rows.slice(PODIUM_PLACES)}
					/>
				) : null}
			</section>
			<SeasonBadges earned={earned} season={season} />
			<LevelMetals />
		</div>
	);
}
