/**
 * A guild's closed week, as the results page reads it: its place among the
 * guilds that scored, its score, the week before to compare with, the
 * week's best member and the viewer's own points. The score is the guild's
 * best COUNTED_MEMBERS members' points on the week's picked contracts
 * (./guilds-rules `weekScore`). Part of GET /api/guilds/:tag/contracts/last-week.
 */
import { z } from "zod";

import { guildPlayerSchema } from "./guilds";

/** Where a guild finished one week. */
export const guildWeekStandingSchema = z.object({
	/** Members whose points made the score. */
	counted: z.number().int(),
	/** Guilds that scored that week. */
	of: z.number().int(),
	/** 1 for the best score; null when the guild scored nothing. */
	place: z.number().int().nullable(),
	score: z.number().int(),
	weekStart: z.string(),
});
export type GuildWeekStanding = z.infer<typeof guildWeekStandingSchema>;

/** The closed week's scores; each part is null when there is nothing to show. */
export const guildWeekResultsSchema = z.object({
	/** The member with the most points that week. */
	best: z
		.object({
			player: guildPlayerSchema,
			points: z.number().int(),
		})
		.nullable(),
	/** The week before, to compare with; null when the guild has no score for it. */
	previous: guildWeekStandingSchema.nullable(),
	/** The closed week; null when the guild picked nothing that week. */
	week: guildWeekStandingSchema.nullable(),
	/** The viewer's own points and place in the guild; null when they scored none. */
	you: z
		.object({
			/** Among the members whose points made the score. */
			counted: z.boolean(),
			/** 1 for the best member. */
			place: z.number().int(),
			points: z.number().int(),
		})
		.nullable(),
});
export type GuildWeekResults = z.infer<typeof guildWeekResultsSchema>;
