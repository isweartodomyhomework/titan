// How long something staff make lasts: a preset or a calendar date, never
// raw seconds (unit-tested in duration.test.ts).

const DAY = 86_400;

export const DURATION_PRESETS = [
	{ id: "1d", label: "1 day", seconds: DAY },
	{ id: "1w", label: "1 week", seconds: 7 * DAY },
	{ id: "1m", label: "1 month", seconds: 30 * DAY },
	{ id: "never", label: "Never", seconds: 0 },
] as const;

export type DurationPreset = (typeof DURATION_PRESETS)[number]["id"];

/** A preset id, or `date:YYYY-MM-DD` (lasts to the end of that day, local time). */
export type DurationChoice = DurationPreset | `date:${string}`;

/** The longest anything may last (the server's limit too). */
export const MAX_DURATION_SECONDS = 10 * 365 * DAY;

const DATE_VALUE = /^date:(\d{4})-(\d{2})-(\d{2})$/;

/** End of the picked day in local time, or null for presets and bad dates. */
export function durationEnd(choice: DurationChoice): Date | null {
	const m = DATE_VALUE.exec(choice);
	if (!m) {
		return null;
	}
	const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const end = new Date(year, month - 1, day, 23, 59, 59);
	// new Date rolls 31 Feb into March; that is not the day staff picked.
	return end.getMonth() === month - 1 && end.getDate() === day ? end : null;
}

/**
 * Seconds from `now` (0 = never ends), or undefined when the choice is not
 * valid: a date in the past or more than ten years away.
 */
export function durationSeconds(
	choice: DurationChoice,
	now: Date
): number | undefined {
	const preset = DURATION_PRESETS.find((p) => p.id === choice);
	if (preset) {
		return preset.seconds;
	}
	const end = durationEnd(choice);
	if (!end) {
		return;
	}
	const seconds = Math.floor((end.getTime() - now.getTime()) / 1000);
	return seconds > 0 && seconds <= MAX_DURATION_SECONDS ? seconds : undefined;
}

/** "Never ends" or "Ends 26 Dec 2026", for the confirm step. */
export function describeDuration(
	choice: DurationChoice,
	now: Date,
	formatDate: (date: Date) => string
): string {
	const seconds = durationSeconds(choice, now);
	if (seconds === undefined) {
		return "Pick a date in the future";
	}
	if (seconds === 0) {
		return "Never ends";
	}
	return `Ends ${formatDate(durationEnd(choice) ?? new Date(now.getTime() + seconds * 1000))}`;
}

/** `YYYY-MM-DD` of a local date, for the date box. */
export function dateInputValue(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
