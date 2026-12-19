// What is live on titan.tf for the Home page (#892): `live_events`
// (src-tauri/src/live_events.rs) reads the same feeds as the site's Play
// page. Each part is null when nothing of its kind runs or its feed failed,
// so its card hides; the row hides when all three are null. Pure, so the
// cards and the tests share the rules.

export interface LiveLegend {
	art: string | null;
	health: number;
	maxHealth: number;
	name: string;
	/** "I" in "Legend I". */
	numeral: string | null;
	/** The fight's phase when it has a name, e.g. "Last stand". */
	phaseLabel: string | null;
}

export interface LiveRaid {
	day: string;
	gamemode: string;
	startedAt: string | null;
}

export interface LiveGoal {
	/** The top contributors' pictures, at most three. */
	avatars: string[];
	expiresAt: string | null;
	goal: number;
	name: string;
	participants: number;
	percent: number;
	progress: number;
}

export interface LiveEvents {
	goal: LiveGoal | null;
	legend: LiveLegend | null;
	raid: LiveRaid | null;
}

export interface LiveCommands {
	live_events: { args: undefined; result: LiveEvents };
}

/** The site page each card opens. */
export const LIVE_PATHS = {
	goal: "/challenges",
	legend: "/return-of-the-legends",
	raid: "/servers",
} as const;

/** How many cards the row shows: 0 hides it. */
export function liveCount(events: LiveEvents | null | undefined): number {
	if (!events) {
		return 0;
	}
	return [events.legend, events.raid, events.goal].filter(Boolean).length;
}

/** 0-100, for a bar; 0 when there is no total. */
export function percentOf(value: number, total: number): number {
	if (!(total > 0)) {
		return 0;
	}
	return Math.min(100, Math.max(0, (value / total) * 100));
}

/** "23.6%": one decimal, as under the bars. */
export const percentLabel = (percent: number) =>
	`${(Math.round(percent * 10) / 10).toFixed(1)}%`;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "3 d 14 h", "2 h 40 min" or "12 min" until `iso`; null once it has passed. */
export function timeLeft(
	iso: string | null,
	now: number = Date.now()
): string | null {
	if (!iso) {
		return null;
	}
	const left = Date.parse(iso) - now;
	if (!(left > 0)) {
		return null;
	}
	if (left >= DAY) {
		const hours = Math.floor((left % DAY) / HOUR);
		const days = `${Math.floor(left / DAY)} d`;
		return hours > 0 ? `${days} ${hours} h` : days;
	}
	if (left >= HOUR) {
		const minutes = Math.floor((left % HOUR) / MINUTE);
		const hours = `${Math.floor(left / HOUR)} h`;
		return minutes > 0 ? `${hours} ${minutes} min` : hours;
	}
	return `${Math.max(1, Math.floor(left / MINUTE))} min`;
}

/** "2 players", "1 player". */
export const players = (count: number) =>
	`${count} ${count === 1 ? "player" : "players"}`;

/**
 * When the daily raid changes: the next 00:00 UTC after it started (raids
 * rotate once a UTC day, at 00:01).
 */
export function raidEndsAt(raid: LiveRaid): string | null {
	const started = raid.startedAt
		? Date.parse(raid.startedAt)
		: Date.parse(`${raid.day}T00:00:00Z`);
	if (Number.isNaN(started)) {
		return null;
	}
	const start = new Date(started);
	return new Date(
		Date.UTC(
			start.getUTCFullYear(),
			start.getUTCMonth(),
			start.getUTCDate() + 1
		)
	).toISOString();
}
