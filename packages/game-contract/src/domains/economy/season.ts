// Economy domain: the snapshot section `season` (the running season and the
// player's season XP and level). Re-exported by domains/economy.ts.
import { z } from "zod";
import { UnixSeconds } from "../../common";
import { defineSection } from "../../registry";

export const SeasonSectionSchema = z.object({
	/** Season end (exclusive), unix seconds. */
	endsAt: UnixSeconds,
	/** Season level (1 at 0 XP, curve in `season.ts`, no cap). */
	level: z.number().int().min(1),
	/** Season number (Season 1, 2, ...). */
	number: z.number().int().min(1),
	/**
	 * Season XP in a season before this one (#1323). Without one the season
	 * level only repeats the career level, so the game shows the career level
	 * alone (include/titan/level.inc, contracts season-level.ts).
	 */
	past: z.boolean(),
	/** Season XP: the same whole XP the reward kernel adds to the score. */
	xp: z.number().int().min(0),
	/** XP the current level needs in total to reach the next one. */
	xpForNextLevel: z.number().int().min(1),
	/** XP earned inside the current level. */
	xpIntoLevel: z.number().int().min(0),
});
export type SeasonSection = z.infer<typeof SeasonSectionSchema>;

export const seasonSection = defineSection({
	description:
		"The current season (a UTC calendar month) and the player's season XP and level (level n needs 1000 + 250 x (n - 1) XP to reach n + 1, no cap). Every profile XP grant also adds the same XP to the season. `null` before the first season opens. Grants patch the hot paths; the rev bumps when the player's season row changes (first XP of a new season included).",
	domain: "economy",
	name: "season",
	schema: SeasonSectionSchema,
	visibility: "public",
});
