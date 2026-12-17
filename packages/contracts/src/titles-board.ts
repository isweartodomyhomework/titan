/**
 * The Titles leaderboard (`GET /api/titles/board`): players ranked by how
 * many titles they earned. Ties go to the rarer best title, then to whoever
 * reached their count first. The home page card shows the top few; the
 * Most titles leaderboard page shows the full list.
 */
import { z } from "zod";

import type { UserHit } from "./core";

/** Rows on the home page card. */
export const TITLES_BOARD_CARD_ROWS = 5;
/** Rows on the leaderboard page (the most the API returns). */
export const TITLES_BOARD_MAX_ROWS = 50;

export const titlesBoardQuerySchema = z.object({
	limit: z.coerce
		.number()
		.int()
		.min(1)
		.max(TITLES_BOARD_MAX_ROWS)
		.default(TITLES_BOARD_CARD_ROWS),
});

/** A player's rarest title: the one fewest players ever earned. */
const bestTitleSchema = z.object({
	id: z.string(),
	/** How many times this player earned it. */
	times: z.number().int().min(1),
});

const titlesBoardRowSchema = z.object({
	best: bestTitleSchema,
	/** Titles earned, every day or week a title was held counts once. */
	count: z.number().int().min(1),
	/** When they reached their count (their latest title). */
	lastAt: z.string(),
	place: z.number().int().min(1),
	/** The site's player card; only the fields every client needs are named. */
	player: z.looseObject({
		avatar: z.string(),
		level: z.number(),
		name: z.string(),
		rebirths: z.number().int().min(1).optional(),
		steamId: z.string(),
	}),
});

export const titlesBoardSchema = z.object({
	/** The signed-in viewer: null when signed out. */
	me: z
		.object({
			count: z.number().int().min(0),
			/** Null until they earn a title. */
			place: z.number().int().min(1).nullable(),
		})
		.nullable(),
	rows: z.array(titlesBoardRowSchema),
	/** Public players with at least one title. */
	total: z.number().int().min(0),
});

export interface TitlesBoardRow
	extends Omit<z.infer<typeof titlesBoardRowSchema>, "player"> {
	player: UserHit;
}

export interface TitlesBoard
	extends Omit<z.infer<typeof titlesBoardSchema>, "rows"> {
	rows: TitlesBoardRow[];
}
