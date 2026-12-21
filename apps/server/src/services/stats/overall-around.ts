// "Around you" on the overall board (#156): the signed-in player's own row
// with up to 5 places above them and the rest of 10 below, on the Global
// board or inside a region or country. Same order as the board: more XP
// first, then the lower profile _id. Every read walks the {score, _id} index
// (Global) or the {country, score, _id} index (a scope), like the board.
import type { OverallRow } from "@hype/contracts/stats";
import { mongoose, ProfileModel } from "@hype/db";

import { cached } from "./cache";
import { addContractRuns } from "./contracts-done";
import { globalRankIndex } from "./global-rank";
import { OVERALL_FIELDS, overallRowOf } from "./leaderboards";
import {
	addNameTags,
	COUNTRY_SCORE_INDEX,
	PLAYER_PROJECTION,
	type ProfileLean,
} from "./player-ref";
import { inScope, type Scope, scopeFilter, scopeKey } from "./scope";

/** Places shown above the player. */
export const AROUND_ABOVE = 5;
/** Rows in the window, the player included. */
export const AROUND_SIZE = 10;
/** A window is shared for this long (it moves only when XP changes). */
export const AROUND_CACHE_MS = 60_000;

type Sort = [string, 1 | -1][];
/** Board order, and the reverse to walk up from the player. */
const DOWN: Sort = [
	["score", -1],
	["_id", 1],
];
const UP: Sort = [
	["score", 1],
	["_id", -1],
];

const FIELDS = { ...PLAYER_PROJECTION, ...OVERALL_FIELDS };

function profilesWhere(
	filter: Record<string, unknown>,
	sort: Sort,
	limit: number
): Promise<ProfileLean[]> {
	if (limit <= 0) {
		return Promise.resolve([]);
	}
	const query = ProfileModel.find(filter)
		.sort(sort)
		.limit(limit)
		.select(FIELDS);
	if ("country" in filter) {
		query.hint(COUNTRY_SCORE_INDEX);
	}
	return query.lean<ProfileLean[]>().exec();
}

/**
 * The player's window of the board in `scope`: rows with the board's ranks
 * (from 1 inside the scope) and, in a region or country, `globalRank`.
 * Empty when the player is not in the scope.
 */
export function overallAround(
	viewer: { _id: mongoose.Types.ObjectId; country?: string | null },
	scope: Scope
): Promise<OverallRow[]> {
	if (!inScope(scope, viewer.country)) {
		return Promise.resolve([]);
	}
	const id = new mongoose.Types.ObjectId(String(viewer._id));
	return cached(
		`lb:around:${scopeKey(scope)}:${String(id)}`,
		AROUND_CACHE_MS,
		async () => {
			const me = await ProfileModel.findById(id)
				.select(FIELDS)
				.lean<ProfileLean>()
				.exec();
			if (!me) {
				return [];
			}
			const where = scopeFilter(scope);
			const score = me.score ?? 0;
			const tiedBefore = { ...where, _id: { $lt: id }, score };
			const tiedAfter = { ...where, _id: { $gt: id }, score };
			const higher = { ...where, score: { $gt: score } };
			const lower = { ...where, score: { $lt: score } };
			const [ahead, tiesAhead, upTies, upHigher, globalRanks] =
				await Promise.all([
					ProfileModel.countDocuments(higher).exec(),
					ProfileModel.countDocuments(tiedBefore).exec(),
					profilesWhere(tiedBefore, UP, AROUND_ABOVE),
					profilesWhere(higher, UP, AROUND_ABOVE),
					scope.kind === "global" ? null : globalRankIndex(),
				]);
			// Nearest first, then turned into board order.
			const above = [...upTies, ...upHigher].slice(0, AROUND_ABOVE).reverse();
			const room = AROUND_SIZE - 1 - above.length;
			const downTies = await profilesWhere(tiedAfter, DOWN, room);
			const downLower = await profilesWhere(
				lower,
				DOWN,
				room - downTies.length
			);
			const window = [...above, me, ...downTies, ...downLower];
			// The player's 0-based place on the board.
			const place = ahead + tiesAhead;
			const first = place - above.length + 1;
			const rows = window.map((p, i) =>
				overallRowOf(p, first + i, globalRanks)
			);
			await Promise.all([
				addNameTags(
					rows.map((r, i) => ({ player: r.player, profile: window[i] }))
				),
				addContractRuns(
					rows,
					window.map((p) => p.userId)
				),
			]);
			return rows;
		}
	);
}
