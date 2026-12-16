// The seasons of the title bar's falling particles (components/
// season-particles.tsx): the same dates as Backstage's title bar. Dates are
// the player's own calendar day. The first season that matches wins, so a
// one-day holiday listed early beats a longer season around it.

export type SeasonId =
	| "new_year"
	| "cny"
	| "valentine"
	| "st_patrick"
	| "easter"
	| "halloween"
	| "christmas";

export interface Season {
	id: SeasonId;
	isActive: (date: Date) => boolean;
	label: string;
	/** Largest particle, px. */
	maxSize: number;
	/** Smallest particle, px. */
	minSize: number;
	/** Emoji, one picked per particle, or round snowflakes drawn in CSS. */
	particles: "snow" | readonly string[];
}

const DECEMBER = 11;
const OCTOBER = 9;
const APRIL = 3;
const MARCH = 2;
const FEBRUARY = 1;
const JANUARY = 0;

const EMOJI = { maxSize: 18, minSize: 8 } as const;

export const SEASONS: readonly Season[] = [
	{
		...EMOJI,
		id: "new_year",
		isActive: (d) =>
			(d.getMonth() === DECEMBER && d.getDate() === 31) ||
			(d.getMonth() === JANUARY && d.getDate() <= 2),
		label: "New Year's",
		particles: ["🥳", "🍾", "🎉", "🎊", "🪅"],
	},
	{
		...EMOJI,
		id: "cny",
		// 14 February belongs to Valentine's Day.
		isActive: (d) =>
			(d.getMonth() === JANUARY && d.getDate() >= 20) ||
			(d.getMonth() === FEBRUARY && d.getDate() <= 18 && d.getDate() !== 14),
		label: "Chinese New Year",
		particles: ["🧧"],
	},
	{
		...EMOJI,
		id: "valentine",
		isActive: (d) => d.getMonth() === FEBRUARY && d.getDate() === 14,
		label: "Valentine's Day",
		particles: ["❤️"],
	},
	{
		...EMOJI,
		id: "st_patrick",
		isActive: (d) => d.getMonth() === MARCH && d.getDate() === 17,
		label: "St. Patrick's Day",
		particles: ["🍀"],
	},
	{
		...EMOJI,
		id: "easter",
		isActive: (d) =>
			(d.getMonth() === MARCH && d.getDate() >= 15) ||
			(d.getMonth() === APRIL && d.getDate() <= 25),
		label: "Easter",
		particles: ["🐰"],
	},
	{
		...EMOJI,
		id: "halloween",
		isActive: (d) => d.getMonth() === OCTOBER,
		label: "Halloween",
		particles: ["🎃"],
	},
	{
		id: "christmas",
		isActive: (d) => d.getMonth() === DECEMBER,
		label: "Christmas",
		maxSize: 6,
		minSize: 2,
		particles: "snow",
	},
];

/** The season on `date`, or null between seasons. */
export function seasonOn(date: Date): Season | null {
	return SEASONS.find((season) => season.isActive(date)) ?? null;
}

export function seasonById(id: string): Season | null {
	return SEASONS.find((season) => season.id === id) ?? null;
}

export interface Particle {
	/** Seconds into its fall at first paint, so they don't start in a row. */
	delay: number;
	/** Sideways drift over one fall, px (the wind). */
	drift: number;
	/** Seconds per fall. */
	duration: number;
	/** The emoji, or null for a snowflake. */
	glyph: string | null;
	/** Distance from the left edge, % of the strip. */
	left: number;
	opacity: number;
	/** px: a snowflake's diameter or an emoji's font size. */
	size: number;
}

const MAX_DRIFT = 50;
const MIN_OPACITY = 0.35;

/** `count` particles of `season` at random places, sizes and speeds. */
export function makeParticles(
	season: Season,
	count: number,
	random: () => number = Math.random
): Particle[] {
	const { maxSize, minSize, particles } = season;
	return Array.from({ length: count }, () => {
		const duration = 2 + random() * 3;
		const glyph =
			particles === "snow"
				? null
				: (particles[Math.floor(random() * particles.length)] ?? null);
		return {
			delay: -random() * duration,
			drift: (random() * 2 - 1) * MAX_DRIFT,
			duration,
			glyph,
			left: random() * 100,
			opacity: MIN_OPACITY + random() * (1 - MIN_OPACITY),
			size: minSize + random() * (maxSize - minSize),
		};
	});
}
