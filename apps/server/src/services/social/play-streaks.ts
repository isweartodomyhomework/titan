// Who is on a play streak right now: the fire behind avatars across the site.
//
// One list for everybody instead of a streak on every player reference: at
// most the players of the last two days can be on it. A streak is counted as
// on the profile (the year of play, profile-activity.ts): days in a row with
// play, UTC, ending today, or yesterday while today is still empty. Private
// profiles are left out: their play is nobody's business.
import { ACTIVITY_GRAPH_DAYS, type PlayStreaks } from "@hype/contracts/social";
import { ProfileModel, ServerDisconnectModel } from "@hype/db";

import { cached } from "../stats/cache";

const DAY_MS = 86_400_000;
const CACHE_MS = 5 * 60_000;
/** Days read at a time, newest first: most streaks end within the first read. */
const CHUNK_DAYS = 28;
/** One day of play is no streak yet (no fire at 1 day, streak-tiers.ts). */
const MIN_DAYS = 2;

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** The days each player played between two UTC midnights (`to` is exclusive). */
async function daysPlayed(steamIds: string[], from: number, to: number) {
	const rows = await ServerDisconnectModel.aggregate<{
		_id: { day: string; steamId: string };
	}>([
		{
			$match: {
				createdAt: { $gte: new Date(from), $lt: new Date(to) },
				sessionTime: { $gt: 0 },
				steamId: { $in: steamIds },
			},
		},
		{
			$group: {
				_id: {
					day: {
						$dateToString: {
							date: "$createdAt",
							format: "%Y-%m-%d",
							timezone: "UTC",
						},
					},
					steamId: "$steamId",
				},
			},
		},
	]);
	const days = new Map<string, Set<string>>();
	for (const { _id } of rows) {
		const own = days.get(_id.steamId) ?? new Set();
		own.add(_id.day);
		days.set(_id.steamId, own);
	}
	return days;
}

/** Players with play today or yesterday whose profile everybody may see. */
async function candidates(yesterday: number): Promise<string[]> {
	const played = await ServerDisconnectModel.aggregate<{ _id: string }>([
		{
			$match: {
				createdAt: { $gte: new Date(yesterday) },
				sessionTime: { $gt: 0 },
			},
		},
		{ $group: { _id: "$steamId" } },
	]);
	const profiles = await ProfileModel.find({
		"settings.privateProfile": { $ne: true },
		steamId: { $in: played.map((row) => row._id) },
	})
		.select("steamId")
		.lean();
	return profiles.flatMap((profile) => profile.steamId ?? []);
}

/** The streaks at `now`, by SteamID64, uncached. */
export async function countPlayStreaks(now = new Date()): Promise<PlayStreaks> {
	const today = Date.UTC(
		now.getUTCFullYear(),
		now.getUTCMonth(),
		now.getUTCDate()
	);
	const oldest = today - (ACTIVITY_GRAPH_DAYS - 1) * DAY_MS;
	const runs = new Map<string, number>();
	let going = await candidates(today - DAY_MS);
	let to = today + DAY_MS;
	while (going.length > 0 && to > oldest) {
		const from = Math.max(oldest, to - CHUNK_DAYS * DAY_MS);
		// biome-ignore lint/performance/noAwaitInLoops: each read needs the players the last one left
		const played = await daysPlayed(going, from, to);
		const next: string[] = [];
		for (const steamId of going) {
			const days = played.get(steamId);
			let time = to - DAY_MS;
			// Today may still be empty: the streak then ends yesterday.
			if (time === today && !days?.has(dayOf(today))) {
				time -= DAY_MS;
			}
			while (time >= from && days?.has(dayOf(time))) {
				runs.set(steamId, (runs.get(steamId) ?? 0) + 1);
				time -= DAY_MS;
			}
			if (time < from) {
				next.push(steamId);
			}
		}
		going = next;
		to = from;
	}
	return {
		streaks: Object.fromEntries(
			[...runs].filter(([, days]) => days >= MIN_DAYS)
		),
	};
}

/** GET /api/social/streaks: the same list for everybody, at most 5 minutes old. */
export const playStreaks = (): Promise<PlayStreaks> =>
	cached("social:play-streaks", CACHE_MS, () => countPlayStreaks());
