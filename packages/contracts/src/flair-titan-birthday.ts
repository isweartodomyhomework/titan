// Titan's birthday: titan.tf was founded on 10 November 2015, and every year
// on that day Titan has a birthday of its own, with its own hat. The hats
// are not party cones (those are the players' birthday hats,
// ./flair-birthday): each one is a proper hat in Titan blue, the TF2 team
// colours and Titan's sword, drawn in web components/flair/hats-titan.tsx
// with colours in flair-titan-birthday.css. Never sold, never traded.
//
// A Titan birthday hat is an event item (`event` on the item): the server
// code of the birthday event gives it, and pickers list it only to players
// who own it, so next year's drawing stays a surprise.
//
// Every birthday needs its hat: `titanHatFor` returns null for a year
// without one. The contracts test "a hat for the next Titan birthday"
// (./flair-titan-birthday.test.ts) fails from the day after a birthday week
// until next year's hat is added here and drawn, so the team gets a red check
// almost a year ahead.
import type { FlairItem } from "./flair-item";

/** The day Titan was founded (UTC midnight). */
export const TITAN_FOUNDED = Date.UTC(2015, 10, 10);
/** Founding year. */
export const TITAN_FOUNDED_YEAR = 2015;
/** Founding month (1 to 12) and day: the birthday. */
export const TITAN_BIRTHDAY = { day: 10, month: 11 } as const;
/** How long the birthday event runs, from the birthday on (days). */
export const TITAN_BIRTHDAY_DAYS = 7;

const DAY_MS = 86_400_000;

/** How old Titan turns on its birthday in `year` (12 in 2027). */
export const titanAge = (year: number): number => year - TITAN_FOUNDED_YEAR;

/** Suffix by last digit, 0 to 3 ("th" for 4 to 9 and 11 to 13). */
const SUFFIX = ["th", "st", "nd", "rd"] as const;

/** "1st", "2nd", "12th", "23rd". */
export function ordinal(n: number): string {
	const teen = n % 100 >= 11 && n % 100 <= 13;
	return `${n}${teen ? "th" : (SUFFIX[n % 10] ?? "th")}`;
}

/** The event's name in `year`, on its items ("Earned in Titan Turns 12"). */
export const titanBirthdayEvent = (year: number): string =>
	`Titan Turns ${titanAge(year)}`;

/** First moment (UTC) of the birthday in `year`. */
export const titanBirthdayStart = (year: number): number =>
	Date.UTC(year, TITAN_BIRTHDAY.month - 1, TITAN_BIRTHDAY.day);

/** First moment (UTC) after the birthday week of `year`. */
export const titanBirthdayEnd = (year: number): number =>
	titanBirthdayStart(year) + TITAN_BIRTHDAY_DAYS * DAY_MS;

/**
 * The birthday week running at `now` (from 10 November, UTC, for
 * TITAN_BIRTHDAY_DAYS days), or null outside it.
 */
export function titanBirthdayNow(
	now: number
): { age: number; until: number; year: number } | null {
	const year = new Date(now).getUTCFullYear();
	return now >= titanBirthdayStart(year) && now < titanBirthdayEnd(year)
		? { age: titanAge(year), until: titanBirthdayEnd(year), year }
		: null;
}

/** The year of the next birthday week that has not ended at `now`. */
export const nextTitanBirthdayYear = (now: number): number => {
	const year = new Date(now).getUTCFullYear();
	return now < titanBirthdayEnd(year) ? year : year + 1;
};

interface TitanHat {
	/** Moving parts (a glint, a flag, a tassel): played like other flair. */
	animated: boolean;
	blurb: string;
	name: string;
	year: number;
}

const HATS: readonly TitanHat[] = [
	{
		animated: true,
		blurb:
			"A Titan blue topper with Titan's sword on the front and a bow in both team colours. Titan's 12th birthday hat, 2027.",
		name: "Founders' Topper",
		year: 2027,
	},
	{
		animated: true,
		blurb:
			"A red crown with gold points that glint and Titan's sword on the front in Titan blue. Titan's 13th birthday hat, 2028.",
		name: "Sword Crown",
		year: 2028,
	},
	{
		animated: true,
		blurb:
			"A BLU bowler with a red band and a Titan blue pennant on top that never stops waving. Titan's 14th birthday hat, 2029.",
		name: "Pennant Bowler",
		year: 2029,
	},
	{
		animated: true,
		blurb:
			"A red fez with a gold sword, a Titan blue trim and a tassel that swings. Titan's 15th birthday hat, 2030.",
		name: "Jubilee Fez",
		year: 2030,
	},
];

/** Catalogue id of a year's Titan birthday hat. */
export const titanHatId = (year: number) => `hat-titan-${year}`;

/** Titan birthday hats as flair items, oldest first (spread into FLAIR). */
export const TITAN_BIRTHDAY_FLAIR: readonly FlairItem[] = HATS.map(
	(h): FlairItem => {
		const event = titanBirthdayEvent(h.year);
		return {
			animated: h.animated,
			blurb: h.blurb,
			event,
			id: titanHatId(h.year),
			kind: "hat",
			name: `${h.name} (${h.year})`,
			quality: "Mythic",
			source: { kind: "event", label: event },
		};
	}
);

/** The hat of Titan's birthday in `year`, or null when that year has none yet. */
export const titanHatFor = (year: number): string | null =>
	HATS.some((h) => h.year === year) ? titanHatId(year) : null;

/** The name of a year's Titan birthday hat without the year, or null. */
export const titanHatName = (year: number): string | null =>
	HATS.find((h) => h.year === year)?.name ?? null;

/** Years that have a Titan birthday hat, oldest first. */
export const TITAN_HAT_YEARS: readonly number[] = HATS.map((h) => h.year);
