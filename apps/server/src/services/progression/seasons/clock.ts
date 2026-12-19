// Season calendar: a season is one UTC calendar month (the 1st 00:00 UTC to
// the 1st of the next month), numbered contiguously from Season 1. A stored
// season's own `endsAt` wins (staff can move the running season's end, #872):
// the seasons after the latest stored one follow from its end alone
// (`seasonAfter`), so the XP hook never waits for the rollover job to create
// the next season's document. `seasonWindow`/`seasonNumberAt` are the plain
// month calendar, true while no season end was moved.

/** Months since year 0 (January 2026 = 2026 * 12). */
export const monthIndex = (at: Date): number =>
	at.getUTCFullYear() * 12 + at.getUTCMonth();

/** Start (the 1st, 00:00 UTC) of the month with this index. */
export const monthStartOfIndex = (index: number): Date =>
	new Date(Date.UTC(Math.floor(index / 12), index % 12, 1));

/** Start of the UTC calendar month containing `at`. */
export const monthStart = (at: Date): Date => monthStartOfIndex(monthIndex(at));

export interface SeasonWindow {
	endsAt: Date;
	name: string;
	number: number;
	startsAt: Date;
}

export const seasonName = (number: number): string => `Season ${number}`;

/** Start and (exclusive) end of season `number`, given Season 1's start. */
export function seasonWindow(
	firstStartsAt: Date,
	number: number
): SeasonWindow {
	const index = monthIndex(firstStartsAt) + number - 1;
	return {
		endsAt: monthStartOfIndex(index + 1),
		name: seasonName(number),
		number,
		startsAt: monthStartOfIndex(index),
	};
}

/** Season number running at `at` (0 = before Season 1). */
export function seasonNumberAt(firstStartsAt: Date, at: Date): number {
	return Math.max(0, monthIndex(at) - monthIndex(firstStartsAt) + 1);
}

const DAY_MS = 86_400_000;

/**
 * The season after `prev` (#872): it starts where `prev` ends and ends on the
 * 1st, 00:00 UTC, of the month after the one holding its first full day.
 * Unedited seasons stay calendar months (a 1 Jan start ends 1 Feb); after a
 * season staff moved to end 28 Feb 2027 15:59 UTC, the next runs to 1 April.
 */
export function nextSeasonWindow(prev: {
	endsAt: Date;
	number: number;
}): SeasonWindow {
	const number = prev.number + 1;
	const startsAt = prev.endsAt;
	return {
		endsAt: monthStartOfIndex(
			monthIndex(new Date(startsAt.getTime() + DAY_MS)) + 1
		),
		name: seasonName(number),
		number,
		startsAt,
	};
}

/** Most seasons computed past the latest stored one (100 years of months). */
const MAX_COMPUTED = 1200;

/**
 * The season running at `at`, at or after the end of `latest` (the latest
 * stored season): the seasons that follow it, one after another.
 */
export function seasonAfter(
	latest: { endsAt: Date; number: number },
	at: Date
): SeasonWindow {
	let window = nextSeasonWindow(latest);
	for (let i = 0; i < MAX_COMPUTED && window.endsAt <= at; i += 1) {
		window = nextSeasonWindow(window);
	}
	return window;
}
