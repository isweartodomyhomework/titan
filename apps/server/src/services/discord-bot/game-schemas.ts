// Wire shapes of the bot API's game routes (routes/discord-game.ts). The data
// files next to this one are typed from them.
import { z } from "zod";

/* --------------------------------- /season -------------------------------- */

export const seasonViewSchema = z.object({
	season: z
		.object({
			active: z.boolean(),
			endsAt: z.iso.datetime(),
			name: z.string(),
			number: z.number().int(),
		})
		.nullable(),
	top: z.array(
		z.object({
			countryCode: z.string().nullable(),
			level: z.number().int(),
			name: z.string(),
			rank: z.number().int(),
			xp: z.number(),
		})
	),
	/** The asker's own standing. Null: no linked account. */
	you: z
		.object({
			level: z.number().int(),
			name: z.string(),
			/** The next season level that gives a badge. Null: all earned. */
			nextBadge: z.object({ level: z.number().int() }).nullable(),
			/** The battle pass running now. Null: none runs. */
			pass: z
				.object({
					level: z.number().int(),
					maxLevel: z.number().int(),
					name: z.string(),
					nextReward: z
						.object({
							image: z.string().nullable(),
							level: z.number().int(),
							name: z.string(),
						})
						.nullable(),
				})
				.nullable(),
			/** A private profile: the bot answers the asker only. */
			private: z.boolean(),
			/** Null: no season XP yet. */
			rank: z.number().int().nullable(),
			xp: z.number(),
			xpForNextLevel: z.number(),
			xpIntoLevel: z.number(),
		})
		.nullable(),
});
export type SeasonView = z.infer<typeof seasonViewSchema>;

/* -------------------------------- /servers -------------------------------- */

export const serversViewSchema = z.object({
	/** People on all listed servers, bots left out. */
	online: z.number().int(),
	servers: z.array(
		z.object({
			bots: z.number().int(),
			countryCode: z.string().nullable(),
			id: z.string(),
			/** The map, or the mission in Mann vs. Machine. */
			map: z.string(),
			name: z.string(),
			/** Everyone on the server, bots included. */
			players: z.number().int(),
			slots: z.number().int(),
		})
	),
	/** False: the status check has not reached any server lately. */
	statusKnown: z.boolean(),
});
export type ServersView = z.infer<typeof serversViewSchema>;
