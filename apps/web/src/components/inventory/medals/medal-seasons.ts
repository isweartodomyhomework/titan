import type { SeasonBadgeKind } from "@hype/contracts/progression";

import type { SeasonRim } from "@/components/progression/level-badge-model";
import type { SeasonLook } from "@/components/seasons/season-look";
import { rankLook } from "@/components/seasons/season-rank-badge";
import { isChristmasSeason } from "@/components/seasons/season-theme";
import { formatNumberFull } from "@/lib/format";

import {
	group,
	type Medal,
	type MedalGroup,
	type MedalSources,
	NO_SEASON,
} from "./medal-types";

/*
 * The season families of the medal collection: the season level card, the
 * battle pass ticket, the season-end medals and the season rank medals. A
 * medal keeps the colours of the season it was earned in; one not earned yet
 * shows the newest season's.
 */

const RIMS: readonly [SeasonRim, number][] = [
	["plain", 1],
	["bronze", 5],
	["silver", 15],
	["gold", 30],
	["spectrum", 50],
];

/** The first season level of a spectrum card with `stars` season stars. */
export const seasonStarsFrom = (stars: number): number => 50 + stars * 50;
const SEASON_END: readonly {
	how: string;
	kind: SeasonBadgeKind;
	name: string;
}[] = [
	{
		how: "Finish a season first on the season board.",
		kind: "top1",
		name: "Season champion",
	},
	{
		how: "Finish a season in the top 10 of the season board.",
		kind: "top10",
		name: "Top 10",
	},
	{
		how: "Finish a season in the top 100 of the season board.",
		kind: "top100",
		name: "Top 100",
	},
	{
		how: "Reach season level 5 before a season ends.",
		kind: "level5",
		name: "Season level 5",
	},
	{
		how: "Reach season level 15 before a season ends.",
		kind: "level15",
		name: "Season level 15",
	},
	{
		how: "Reach season level 30 before a season ends.",
		kind: "level30",
		name: "Season level 30",
	},
	{
		how: "Reach season level 50 before a season ends.",
		kind: "level50",
		name: "Season level 50",
	},
];

/** Season rank metals, best first, with the places each one covers. */
const RANK_METALS: readonly { from: number; metal: string; to: number }[] = [
	{ from: 1, metal: "australium", to: 1 },
	{ from: 2, metal: "gold", to: 3 },
	{ from: 4, metal: "silver", to: 10 },
	{ from: 11, metal: "bronze", to: 25 },
	{ from: 26, metal: "steel", to: 50 },
	{ from: 51, metal: "tin", to: 100 },
];
/** "Season 3", "Season 3 and Season 5", "Season 3, Season 5 and 2 more". */
export function seasonsText(numbers: readonly number[]): string {
	const sorted = [...new Set(numbers)].sort((a, b) => a - b);
	const names = sorted.map((n) => `Season ${formatNumberFull(n)}`);
	if (names.length <= 2) {
		return names.join(" and ");
	}
	if (names.length === 3) {
		return `${names[0]}, ${names[1]} and ${names[2]}`;
	}
	return `${names[0]}, ${names[1]} and ${formatNumberFull(names.length - 2)} more`;
}

const xmasSuffix = (season: SeasonLook | undefined): string =>
	season && season.number > 0 && isChristmasSeason(season) ? ":xmas" : "";
/** The best season level ever reached, and the season it was reached in. */
export function bestSeason(
	sources: MedalSources,
	byNumber: ReadonlyMap<number, SeasonLook>
): { level: number; season: SeasonLook | undefined } {
	let level = 0;
	let season: SeasonLook | undefined;
	const consider = (lv: number | null | undefined, n: number | undefined) => {
		if (lv && lv > level) {
			level = lv;
			season = n === undefined ? undefined : byNumber.get(n);
		}
	};
	for (const h of sources.seasons?.history ?? []) {
		consider(h.level, h.season);
	}
	const current = sources.seasons?.current;
	consider(current?.standing?.level, current?.season.number);
	consider(sources.levels?.season, current?.season.number);
	return { level, season };
}

export function seasonCardGroup(
	sources: MedalSources,
	byNumber: ReadonlyMap<number, SeasonLook>
): MedalGroup {
	const best = bestSeason(sources, byNumber);
	const card = (
		rim: SeasonRim,
		stars: number,
		from: number,
		name: string
	): Medal => {
		const earned = best.level >= from;
		return {
			art: { kind: "level", level: "season", value: from },
			detail:
				earned && best.season
					? `Best: level ${formatNumberFull(best.level)} in Season ${formatNumberFull(best.season.number)}`
					: null,
			earned,
			family: "season",
			how: `Reach season level ${formatNumberFull(from)} in any season.`,
			id: `season-${rim}-${stars}`,
			model: `season:${rim}:${stars}`,
			name,
			number: from,
			season: earned ? best.season : undefined,
		};
	};
	const medals = RIMS.map(([rim, from]) =>
		card(
			rim,
			0,
			from,
			rim === "plain"
				? "Season card"
				: `${rim[0]?.toUpperCase()}${rim.slice(1)} rim`
		)
	);
	for (let stars = 1; stars <= 5; stars += 1) {
		medals.push(
			card(
				"spectrum",
				stars,
				seasonStarsFrom(stars),
				`Spectrum ${"★".repeat(stars)}`
			)
		);
	}
	return group(
		"season",
		"Season level",
		"The season card: its rim changes at levels 5, 15, 30 and 50, then a star every 50 levels.",
		medals
	);
}

export function passGroup(sources: MedalSources): MedalGroup {
	const level = sources.levels?.battlepass ?? null;
	return group(
		"pass",
		"Battle pass",
		"The battle pass ticket, with your level in the running pass.",
		[
			{
				art: { kind: "level", level: "pass", value: level ?? 1 },
				detail: level
					? `Level ${formatNumberFull(level)} in the running pass`
					: null,
				earned: level !== null,
				family: "pass",
				how: "Earn battle pass XP in a running battle pass.",
				id: "pass-number",
				model: "pass:number",
				name: "Battle pass",
				number: level ?? 1,
			},
		]
	);
}
/** Newest first. */
const newest = (a: SeasonLook, b: SeasonLook) => b.number - a.number;

export function seasonEndGroup(
	sources: MedalSources,
	byNumber: ReadonlyMap<number, SeasonLook>,
	preview: SeasonLook
): MedalGroup {
	const badges = sources.seasons?.badges ?? [];
	return group(
		"season-end",
		"Season medals",
		"Given out when a season ends, for the final place and level. Each keeps its season's colours.",
		SEASON_END.map(({ how, kind, name }) => {
			const seasons = badges
				.filter((b) => b.kind === kind)
				.map(
					(b) => byNumber.get(b.season) ?? { ...NO_SEASON, number: b.season }
				)
				.sort(newest);
			const [latest] = seasons;
			const look = latest ?? preview;
			return {
				art: { badge: kind, kind: "season-end", season: look },
				detail: latest ? seasonsText(seasons.map((s) => s.number)) : null,
				earned: Boolean(latest),
				family: "season-end",
				how,
				id: `season-end-${kind}`,
				model: `season-end:${kind}${xmasSuffix(look)}`,
				name,
				season: look.number > 0 ? look : undefined,
			} satisfies Medal;
		})
	);
}

export function seasonRankGroup(
	sources: MedalSources,
	preview: SeasonLook
): MedalGroup {
	const ranks = sources.seasons?.ranks ?? [];
	return group(
		"season-rank",
		"Season rank medals",
		"The exact final place of a paid season's top 100, struck in the metal of its reward tier.",
		RANK_METALS.map(({ from, metal, to }) => {
			const mine = ranks
				.filter((r) => rankLook(r.rank).metal === metal)
				.sort((a, b) => b.season.number - a.season.number || a.rank - b.rank);
			const [best] = mine;
			const season: SeasonLook = best
				? { ...best.season, status: "frozen" }
				: preview;
			const { name } = rankLook(from);
			return {
				art: {
					kind: "season-rank",
					place: best?.rank ?? from,
					season,
				},
				detail: best
					? mine
							.slice(0, 3)
							.map(
								(r) =>
									`#${formatNumberFull(r.rank)} in Season ${formatNumberFull(r.season.number)}`
							)
							.join(", ")
					: null,
				earned: Boolean(best),
				family: "season-rank",
				how:
					from === to
						? "Finish a paid season first."
						: `Finish a paid season between #${from} and #${to}.`,
				id: `season-rank-${metal}`,
				model: `season-rank:${metal}${xmasSuffix(season)}`,
				name,
				place: best?.rank ?? from,
				season: season.number > 0 ? season : undefined,
			} satisfies Medal;
		})
	);
}
