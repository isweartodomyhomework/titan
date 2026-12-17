// The Titles leaderboard: players ranked by how many titles they earned.
//
// Every row of daily_titles that a player held counts once (a title of the
// day for one day, a region owner for one week). Revoked rows, resting rows
// and rows that have not started do not count. Ties go to the player whose
// best title is rarer (fewer awards of it in all time), then to whoever
// reached their count first, then to the older account.
//
// Privacy: a private profile is never listed and takes no place; it still
// sees its own place (counted among the public players ahead of it).
import {
	TITLES_BOARD_MAX_ROWS,
	type TitlesBoard,
	type TitlesBoardRow,
} from "@hype/contracts/titles-board";
import { titlePriority } from "@hype/contracts/titles-catalog";
import { DailyTitleModel, ProfileModel } from "@hype/db";

import { toUserHits, USER_HIT_FIELDS } from "../core/search";
import { cached } from "../stats/cache";

import { TITLES_CACHE } from "./race";

/** The board is a few hundred players at most; five minutes is fresh enough. */
export const BOARD_TTL_MS = 5 * 60_000;

/** Earned titles of one player, one entry per title id. */
export interface EarnedTitles {
	titles: { firstAt: Date; id: string; lastAt: Date; times: number }[];
	userId: string;
}

export interface RankedHolder {
	best: { id: string; times: number };
	count: number;
	lastAt: Date;
	userId: string;
}

/**
 * Order players by titles earned. `awards` is how many times each title was
 * ever earned, by anyone: the rarest title is the one with the fewest.
 */
export function rankHolders(
	players: EarnedTitles[],
	awards: Map<string, number>
): RankedHolder[] {
	const rarity = (id: string) => awards.get(id) ?? 0;
	const ranked = players.flatMap((player): RankedHolder[] => {
		const [best] = [...player.titles].sort(
			(a, b) =>
				rarity(a.id) - rarity(b.id) ||
				titlePriority(a.id) - titlePriority(b.id) ||
				a.firstAt.getTime() - b.firstAt.getTime()
		);
		if (!best) {
			return [];
		}
		return [
			{
				best: { id: best.id, times: best.times },
				count: player.titles.reduce((sum, t) => sum + t.times, 0),
				lastAt: new Date(
					Math.max(...player.titles.map((t) => t.lastAt.getTime()))
				),
				userId: player.userId,
			},
		];
	});
	return ranked.sort(
		(a, b) =>
			b.count - a.count ||
			rarity(a.best.id) - rarity(b.best.id) ||
			a.lastAt.getTime() - b.lastAt.getTime() ||
			a.userId.localeCompare(b.userId)
	);
}

interface Grouped {
	_id: { titleId: string; userId: unknown };
	firstAt: Date;
	lastAt: Date;
	times: number;
}

/** Every player who earned a title, ranked (private ones included). */
async function rankedHolders(now: Date): Promise<RankedHolder[]> {
	const groups = await DailyTitleModel.aggregate<Grouped>([
		{
			$match: {
				revokedAt: null,
				startsAt: { $lte: now },
				userId: { $ne: null },
			},
		},
		{
			$group: {
				_id: { titleId: "$titleId", userId: "$userId" },
				firstAt: { $min: "$startsAt" },
				lastAt: { $max: "$startsAt" },
				times: { $sum: 1 },
			},
		},
	]);
	const awards = new Map<string, number>();
	const players = new Map<string, EarnedTitles>();
	for (const group of groups) {
		const { titleId } = group._id;
		const userId = String(group._id.userId);
		awards.set(titleId, (awards.get(titleId) ?? 0) + group.times);
		const player = players.get(userId) ?? { titles: [], userId };
		player.titles.push({
			firstAt: group.firstAt,
			id: titleId,
			lastAt: group.lastAt,
			times: group.times,
		});
		players.set(userId, player);
	}
	return rankHolders([...players.values()], awards);
}

interface Board {
	/** Public players in order, with their place. */
	listed: TitlesBoardRow[];
	/** Every holder in order and whether they are private. */
	order: { count: number; private: boolean; userId: string }[];
	total: number;
}

interface PrivacyRow {
	settings?: { privateProfile?: boolean | null } | null;
	userId: unknown;
}

async function loadBoard(now: Date): Promise<Board> {
	const ranked = await rankedHolders(now);
	const privacy = await ProfileModel.find({
		userId: { $in: ranked.map((r) => r.userId) },
	})
		.select("userId settings.privateProfile")
		.lean<PrivacyRow[]>();
	const known = new Map(
		privacy.map((p) => [String(p.userId), p.settings?.privateProfile === true])
	);
	// A holder without a profile (account gone) is left out like a private one.
	const order = ranked.map((r) => ({
		count: r.count,
		private: known.get(r.userId) ?? true,
		userId: r.userId,
	}));
	const shown = ranked
		.filter((r) => known.get(r.userId) === false)
		.slice(0, TITLES_BOARD_MAX_ROWS);
	const profiles = await ProfileModel.find({
		userId: { $in: shown.map((r) => r.userId) },
	})
		.select(USER_HIT_FIELDS)
		.lean<Parameters<typeof toUserHits>[0]>();
	const hits = new Map(
		(await toUserHits(profiles)).map((hit) => [hit.userId, hit])
	);
	const listed = shown.flatMap((r, i): TitlesBoardRow[] => {
		const player = hits.get(r.userId);
		return player
			? [
					{
						best: r.best,
						count: r.count,
						lastAt: r.lastAt.toISOString(),
						place: i + 1,
						player,
					},
				]
			: [];
	});
	return {
		listed,
		order,
		total: order.filter((o) => !o.private).length,
	};
}

/** The viewer's own count and place among the public players. */
function placeOf(board: Board, userId: string): TitlesBoard["me"] {
	let ahead = 0;
	for (const holder of board.order) {
		if (holder.userId === userId) {
			return { count: holder.count, place: ahead + 1 };
		}
		if (!holder.private) {
			ahead += 1;
		}
	}
	return { count: 0, place: null };
}

/** The top `limit` players, and the viewer's own place when signed in. */
export async function titlesBoard(
	limit: number,
	viewerId: string | null,
	now: Date = new Date()
): Promise<TitlesBoard> {
	const board = await cached(`${TITLES_CACHE}board`, BOARD_TTL_MS, () =>
		loadBoard(now)
	);
	return {
		me: viewerId ? placeOf(board, viewerId) : null,
		rows: board.listed.slice(0, limit),
		total: board.total,
	};
}
