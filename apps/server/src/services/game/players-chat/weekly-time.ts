// The hours behind the weekly 10/25/50 h rewards (#1206): time on titan game
// servers (`GamePlaytimeDay.total`) plus active time on titan.tf and in the
// launcher (`WebPlaytimeDay.seconds`), over the last 7 UTC days. Each day
// counts at most 24 h. The web heartbeat never credits a minute an open game
// session already counts (web-playtime.ts), so the two do not overlap.
//
// Only the weekly rewards use this sum: leaderboards, titles, referrals and
// the monthly hours stay game-only (`secondsSince`).
import {
	GamePlaytimeDayModel,
	type mongoose,
	WebPlaytimeDayModel,
} from "@hype/db";

import { daysBefore } from "./util";

/** Days the weekly hours look back over (today included). */
export const WEEK_DAYS = 7;
/** Seconds one day may add to the weekly hours, game and web together. */
const MAX_DAY_SECONDS = 86_400;

export interface DaySeconds {
	day: string;
	seconds: number;
}

/** Game and web seconds summed per day, each day capped at 24 h. */
export function mergeDaySeconds(
	game: readonly DaySeconds[],
	web: readonly DaySeconds[]
): number {
	const byDay = new Map<string, number>();
	for (const row of [...game, ...web]) {
		const seconds = Math.max(0, row.seconds);
		byDay.set(row.day, (byDay.get(row.day) ?? 0) + seconds);
	}
	let total = 0;
	for (const seconds of byDay.values()) {
		total += Math.min(seconds, MAX_DAY_SECONDS);
	}
	return total;
}

/**
 * Weekly reward seconds of `steamId`: game and web time of the last 7 UTC
 * days. Pass the session inside a transaction so its own writes count.
 */
export async function weeklySeconds(
	steamId: string,
	now: Date,
	session?: mongoose.ClientSession | null
): Promise<number> {
	const since = { day: { $gte: daysBefore(now, WEEK_DAYS - 1) }, steamId };
	const options = session ? { session } : {};
	// One after the other: a transaction's session runs one operation at a time.
	const game = await GamePlaytimeDayModel.find(
		since,
		{ day: 1, total: 1 },
		options
	).lean<{ day: string; total?: number }[]>();
	const web = await WebPlaytimeDayModel.find(
		since,
		{ day: 1, seconds: 1 },
		options
	).lean<{ day: string; seconds?: number }[]>();
	return mergeDaySeconds(
		game.map((r) => ({ day: r.day, seconds: r.total ?? 0 })),
		web.map((r) => ({ day: r.day, seconds: r.seconds ?? 0 }))
	);
}
