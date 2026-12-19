// Global boss rotation of Return of the Legends (#871). The community "damage
// the global boss" contracts (#775) aim at one legend at a time, and the
// target changes every 24/7 hours (about 3 h 26 min), so every legend gets a
// turn every day. The order runs I to VII on even UTC days and VII to I on odd
// ones, so a legend whose turn fell in quiet hours one day lands in other
// hours the next.
//
// Everything here is computed from the clock alone, with a fixed reset at
// 00:00 UTC: the API, the site, the Discord bot and the game plugins agree
// without a job or a stored schedule. Each legend keeps its own shared health
// between turns (that lives with the legend, not here).

/** Turns in a day: one per legend (LEGEND_COUNT in legends-hunt.ts). */
export const ROTATION_TURNS = 7;

/** A rotation day: 00:00 to 24:00 UTC. */
export const ROTATION_DAY_MS = 86_400_000;

/** One turn of the rotation. */
export interface RotationTurn {
	/** UTC day number (days since 1970-01-01). */
	day: number;
	/** End of the turn (start of the next one). */
	endsAt: Date;
	/** True on the days that run VII to I. */
	reversed: boolean;
	/** The legend's slot (1 to `turns`) that is the target in this turn. */
	slot: number;
	/** Start of the turn. */
	startsAt: Date;
	/** Index of the turn in its day, 0 to `turns - 1`. */
	turn: number;
}

/** UTC day number of `at`. */
export function rotationDay(at: Date): number {
	return Math.floor(at.getTime() / ROTATION_DAY_MS);
}

/** True on the days whose order runs from the last slot to the first. */
export function rotationReversed(day: number): boolean {
	return Math.abs(day % 2) === 1;
}

/**
 * Start of turn `turn` of `day`, in ms. A day does not split into whole
 * milliseconds by 7, so each boundary is rounded on its own: the turns tile
 * the day with no gap, and turn `turns` is the next midnight.
 */
function turnStartMs(day: number, turn: number, turns: number): number {
	return day * ROTATION_DAY_MS + Math.round((turn * ROTATION_DAY_MS) / turns);
}

function turnOf(day: number, turn: number, turns: number): RotationTurn {
	const reversed = rotationReversed(day);
	return {
		day,
		endsAt: new Date(turnStartMs(day, turn + 1, turns)),
		reversed,
		slot: reversed ? turns - turn : turn + 1,
		startsAt: new Date(turnStartMs(day, turn, turns)),
		turn,
	};
}

/** The turn running at `at`: whose legend is the target, and until when. */
export function rotationTurnAt(
	at: Date,
	turns: number = ROTATION_TURNS
): RotationTurn {
	const count = Math.max(1, Math.floor(turns));
	const day = rotationDay(at);
	const ms = at.getTime();
	let turn = Math.floor(
		((ms - day * ROTATION_DAY_MS) * count) / ROTATION_DAY_MS
	);
	turn = Math.min(count - 1, Math.max(0, turn));
	// The rounded boundaries can sit a millisecond off the plain division.
	while (turn > 0 && turnStartMs(day, turn, count) > ms) {
		turn -= 1;
	}
	while (turn < count - 1 && turnStartMs(day, turn + 1, count) <= ms) {
		turn += 1;
	}
	return turnOf(day, turn, count);
}

/** The turn after `current` (the first turn of the next day after the last). */
export function rotationNextTurn(
	current: RotationTurn,
	turns: number = ROTATION_TURNS
): RotationTurn {
	const count = Math.max(1, Math.floor(turns));
	return current.turn + 1 < count
		? turnOf(current.day, current.turn + 1, count)
		: turnOf(current.day + 1, 0, count);
}

/** Every turn of the UTC day that holds `at`, in order. */
export function rotationSchedule(
	at: Date,
	turns: number = ROTATION_TURNS
): RotationTurn[] {
	const count = Math.max(1, Math.floor(turns));
	const day = rotationDay(at);
	return Array.from({ length: count }, (_, turn) => turnOf(day, turn, count));
}
