// One-off for #726: the game servers sent no `play_time` until the update
// that fixed it, so "Home for the Holidays" stayed at 0 for everybody. This
// credits the play time players already had, from the daily play buckets
// (`GamePlaytimeDay`): seconds on RED or BLU minus seconds AFK, one point per
// full minute, the same rule the game uses now.
//
// - Days counted: from the UTC day the player got the challenge (never before
//   the pack went live) up to, not including, `until`. Run it with `until` =
//   the UTC day the game update went live: from then on the servers count.
// - Progress stops one point short of the goal, so the last point comes from
//   the game and the completion, rewards and set bonus run the normal way.
// - Each challenge row is credited once (a `PushOnce` claim in the same
//   transaction), so a second run changes nothing.
// - Only active rows of the season pack's `play_time` challenges change;
//   other challenges keep their progress.
import {
	ChallengeModel,
	ChallengeSetModel,
	GamePlaytimeDayModel,
	LawModuleModel,
	PushOnceModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { type SeasonPack, SMISSMAS_2026 } from "./season-pack";

const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/u;

export interface PlayTimeCreditResult {
	/** Rows credited before (claimed), left as they are. */
	alreadyCredited: number;
	/** Rows that get (or with `write`, got) points. */
	credited: number;
	/** Points given in total. */
	points: number;
	/** Active rows read. */
	scanned: number;
	/** The pack or its `play_time` challenge is missing. */
	skipped?: "no-pack" | "no-challenge";
}

interface Options {
	pack?: SeasonPack;
	/** UTC day `YYYY-MM-DD`, not included: the day the game update went live. */
	until: string;
	write: boolean;
}

/** UTC day `YYYY-MM-DD` of a date. */
export const utcDay = (date: Date): string => date.toISOString().slice(0, 10);

/** Full minutes on a team and not AFK in the buckets of `days`. */
function minutesOf(rows: { afk?: number; blu?: number; red?: number }[]) {
	let seconds = 0;
	for (const row of rows) {
		seconds += Math.max(0, (row.red ?? 0) + (row.blu ?? 0) - (row.afk ?? 0));
	}
	return Math.floor(seconds / 60);
}

/** The pack's set and the goal of each of its `play_time` challenges. */
async function packChallenges(pack: SeasonPack) {
	const set = await ChallengeSetModel.findOne(
		{ seasonKey: pack.key },
		{ expiresAt: 1, unlockAt: 1 }
	).lean();
	if (!set) {
		return { skipped: "no-pack" as const };
	}
	const module = await LawModuleModel.findOne(
		{ code: "play_time" },
		{ _id: 1 }
	).lean();
	const challenges = module
		? await ChallengeModel.find(
				{ lawModuleId: module._id, setId: set._id },
				{ points: 1 }
			).lean()
		: [];
	if (challenges.length === 0) {
		return { skipped: "no-challenge" as const };
	}
	return {
		goal: new Map(challenges.map((c) => [String(c._id), c.points])),
		ids: challenges.map((c) => c._id),
		set,
	};
}

/**
 * Claims `key` and adds `minutes` to the active row, capped at `cap`, in one
 * transaction. Returns the points given, or "claimed" when the key was taken.
 */
async function claimAndCredit(
	rowId: unknown,
	key: string,
	minutes: number,
	cap: number,
	expiresAt: Date
): Promise<number | "claimed"> {
	try {
		return await withTransaction(async (session) => {
			await PushOnceModel.create([{ expiresAt, key }], { session });
			const before = await UserChallengeModel.findOneAndUpdate(
				{ _id: rowId, status: "active" },
				[
					{
						$set: {
							progress: {
								$max: [
									"$progress",
									{ $min: [{ $add: ["$progress", minutes] }, cap] },
								],
							},
						},
					},
				],
				{ returnDocument: "before", session, updatePipeline: true }
			).lean();
			return before ? Math.max(0, Math.min(minutes, cap - before.progress)) : 0;
		});
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			return "claimed";
		}
		throw error;
	}
}

export async function creditSeasonPlayTime({
	pack = SMISSMAS_2026,
	until,
	write,
}: Options): Promise<PlayTimeCreditResult> {
	if (!DAY_RE.test(until)) {
		throw new Error(`until must be a UTC day YYYY-MM-DD, got "${until}"`);
	}
	const result: PlayTimeCreditResult = {
		alreadyCredited: 0,
		credited: 0,
		points: 0,
		scanned: 0,
	};
	const found = await packChallenges(pack);
	if ("skipped" in found) {
		return { ...result, skipped: found.skipped };
	}
	const { goal, ids, set } = found;
	const rows = await UserChallengeModel.find(
		{ challengeId: { $in: ids }, status: "active" },
		{ challengeId: 1, progress: 1, receivedAt: 1, steamId: 1 }
	).lean();
	const claimExpires = new Date(
		(set.expiresAt?.getTime() ?? Date.now()) + 30 * DAY_MS
	);
	for (const row of rows) {
		result.scanned += 1;
		const cap = (goal.get(String(row.challengeId)) ?? 0) - 1;
		const start = Math.max(
			set.unlockAt?.getTime() ?? 0,
			row.receivedAt?.getTime() ?? 0
		);
		const from = utcDay(new Date(start));
		if (from >= until || row.progress >= cap) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one small read per player, a one-off run
		const days = await GamePlaytimeDayModel.find(
			{ day: { $gte: from, $lt: until }, steamId: row.steamId },
			{ afk: 1, blu: 1, red: 1 }
		).lean();
		const minutes = minutesOf(days);
		if (minutes === 0) {
			continue;
		}
		const key = `season-play-time:${pack.key}:${String(row._id)}`;
		let given: number | "claimed";
		if (write) {
			given = await claimAndCredit(row._id, key, minutes, cap, claimExpires);
		} else {
			given = (await PushOnceModel.exists({ key }))
				? "claimed"
				: Math.min(minutes, cap - row.progress);
		}
		if (given === "claimed") {
			result.alreadyCredited += 1;
		} else if (given > 0) {
			result.credited += 1;
			result.points += given;
		}
	}
	return result;
}
