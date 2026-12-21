// The hours behind the weekly 10/25/50 h rewards (#1206): time on titan game
// servers (`GamePlaytimeDay.total`) plus active time on titan.tf and in the
// launcher (`WebPlaytimeDay.seconds`), over the last 7 UTC days. Web time
// only fills a day up to 24 h; game time counts as before. The web heartbeat
// never credits a minute an open game session already counts
// (web-playtime.ts), so the two do not overlap.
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

/**
 * Game and web seconds summed per day. Game time counts as it always has;
 * web time only fills a day up to 24 h.
 */
export function mergeDaySeconds(
	game: readonly DaySeconds[],
	web: readonly DaySeconds[]
): number {
	const gameByDay = new Map<string, number>();
	let total = 0;
	for (const row of game) {
		const seconds = Math.max(0, row.seconds);
		gameByDay.set(row.day, (gameByDay.get(row.day) ?? 0) + seconds);
		total += seconds;
	}
	for (const row of web) {
		const room = Math.max(0, MAX_DAY_SECONDS - (gameByDay.get(row.day) ?? 0));
		total += Math.min(Math.max(0, row.seconds), room);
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
