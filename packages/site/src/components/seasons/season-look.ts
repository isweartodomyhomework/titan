/**
 * The look of seasons: which colour a season wears and which metal a level is.
 *
 * Seasons are calendar months (UTC). Each one wears a different spot on the
 * 2026 accent gradient, so a year of seasons walks the whole gradient once
 * and each season still shows only a couple of its colours (`.season-paint`
 * in seasons.css reads `--season-at`).
 *
 * Level metals follow the badge milestones of the seasons API: 5, 15, 30
 * and 50. Australium, from 50, wears the full drifting gradient.
 */

import { compactNumber } from "@hype/contracts/number-format";

/** The parts of a season the visuals need (structurally a SeasonDto). */
export interface SeasonLook {
	endsAt: string;
	name: string;
	number: number;
	startsAt: string;
	status: "active" | "frozen";
}

export type LevelTier = "tin" | "bronze" | "silver" | "gold" | "australium";

export const LEVEL_TIERS: {
	from: number;
	id: LevelTier;
	name: string;
}[] = [
	{ from: 1, id: "tin", name: "Tin" },
	{ from: 5, id: "bronze", name: "Bronze" },
	{ from: 15, id: "silver", name: "Silver" },
	{ from: 30, id: "gold", name: "Gold" },
	{ from: 50, id: "australium", name: "Australium" },
];

/** The metal for a season level. */
export function tierFor(level: number): (typeof LEVEL_TIERS)[number] {
	let [tier] = LEVEL_TIERS;
	for (const t of LEVEL_TIERS) {
		if (level >= t.from) {
			tier = t;
		}
	}
	return tier;
}

/** The next metal and the level it starts at, or null at Australium. */
export function nextTier(level: number): (typeof LEVEL_TIERS)[number] | null {
	return LEVEL_TIERS.find((t) => t.from > level) ?? null;
}

/** Where on the gradient (0 to 100) the season sits: January 0, December 100. */
export function seasonAt(season: Pick<SeasonLook, "startsAt">): number {
	const month = new Date(season.startsAt).getUTCMonth();
	return Number.isNaN(month) ? 0 : Math.round((month / 11) * 100);
}

/** The 2026 accent gradient's stops: position, then oklch L, C, H. */
const STOPS: [number, number, number, number][] = [
	[0, 0.831, 0.139, 72],
	[0.14, 0.699, 0.226, 351.9],
	[0.29, 0.674, 0.289, 320.6],
	[0.43, 0.649, 0.189, 276],
	[0.57, 0.878, 0.138, 202.9],
	[0.71, 0.896, 0.184, 152.9],
	[0.86, 0.938, 0.2, 122.8],
	[1, 0.831, 0.139, 72],
];

type Oklch = readonly [l: number, c: number, h: number];

/** The gradient's colour at `at` (0 to 1), mixed in oklch along the shorter hue arc. */
function gradientAt(at: number): Oklch {
	let i = 0;
	while (i < STOPS.length - 2 && at > (STOPS[i + 1]?.[0] ?? 1)) {
		i += 1;
	}
	const a = STOPS[i] ?? STOPS[0];
	const b = STOPS[i + 1] ?? a;
	if (!(a && b)) {
		return [0.831, 0.139, 72];
	}
	const t = b[0] === a[0] ? 0 : (at - a[0]) / (b[0] - a[0]);
	const turn = ((b[3] - a[3] + 540) % 360) - 180;
	const mix = (x: number, y: number) => x + (y - x) * t;
	return [mix(a[1], b[1]), mix(a[2], b[2]), (a[3] + turn * t + 360) % 360];
}

/** The middle of the stretch of gradient that `.season-paint` shows (six boxes wide). */
const spotOf = (season: Pick<SeasonLook, "startsAt">): number =>
	(seasonAt(season) / 100) * (5 / 6) + 1 / 12;

/**
 * The season's one solid colour: the middle of the stretch of gradient that
 * `.season-paint` shows for it, mixed in oklch along the shorter hue arc like
 * the CSS gradient. For fills that need a flat colour, such as the level bar
 * and its wave.
 */
export function seasonColor(season: Pick<SeasonLook, "startsAt">): string {
	const [l, c, h] = gradientAt(spotOf(season));
	return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;
}

/**
 * The season's colour and its two neighbours on its stretch of the gradient,
 * as oklch numbers, for art that shades in the season's own colours (the
 * season rank badge).
 */
export function seasonPaintAt(season: Pick<SeasonLook, "startsAt">): {
	after: Oklch;
	at: Oklch;
	before: Oklch;
} {
	const at = spotOf(season);
	const clamp = (n: number) => Math.min(1, Math.max(0, n));
	return {
		after: gradientAt(clamp(at + 1 / 18)),
		at: gradientAt(at),
		before: gradientAt(clamp(at - 1 / 18)),
	};
}

/** "2026", from the season's start. */
export function seasonYear(season: Pick<SeasonLook, "startsAt">): string {
	const d = new Date(season.startsAt);
	return Number.isNaN(d.getTime()) ? "" : String(d.getUTCFullYear());
}

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

/** "Nov 2026", from the season's start. */
export function seasonMonth(season: Pick<SeasonLook, "startsAt">): string {
	const d = new Date(season.startsAt);
	if (Number.isNaN(d.getTime())) {
		return "";
	}
	return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

/**
 * The season's big title. The API names seasons "Season 3", which the banner
 * already says, so the title is the month it runs in; a season given a name
 * of its own keeps that name.
 */
export function seasonTitle(
	season: Pick<SeasonLook, "name" | "number" | "startsAt">
): string {
	const name = season.name.trim();
	if (name && name.toLowerCase() !== `season ${season.number}`) {
		return name;
	}
	const d = new Date(season.startsAt);
	return Number.isNaN(d.getTime())
		? `Season ${season.number}`
		: (MONTH_NAMES[d.getUTCMonth()] ?? "");
}

/** "12 d 4 h", "5 h 20 m" or "3 m" until `iso`; null once it has passed. */
export function timeLeft(iso: string, now = Date.now()): string | null {
	const ms = new Date(iso).getTime() - now;
	if (!Number.isFinite(ms) || ms <= 0) {
		return null;
	}
	const minutes = Math.floor(ms / 60_000);
	const days = Math.floor(minutes / 1440);
	const hours = Math.floor((minutes % 1440) / 60);
	if (days > 0) {
		return `${days} d ${hours} h`;
	}
	if (hours > 0) {
		return `${hours} h ${minutes % 60} m`;
	}
	return `${Math.max(1, minutes)} m`;
}

/** 9,999, then 12.4K, 130M (the site-wide rule). */
export const formatXp = (xp: number): string => compactNumber(Math.floor(xp));
