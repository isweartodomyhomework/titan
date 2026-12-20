// Wire shapes of the bot API's game routes (routes/discord-game.ts). The data
// files next to this one are typed from them.
import { z } from "zod";

import { playerCardSchema } from "./schemas";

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
			/**
			 * Where the machine runs ("VA", "DE", "HK"; serverPlaceCode). Optional
			 * so a bot from before it keeps reading the list.
			 */
			place: z.string().optional(),
			/** People on the server; its bots are counted in `bots` only. */
			players: z.number().int(),
			slots: z.number().int(),
		})
	),
	/** False: the status check has not reached any server lately. */
	statusKnown: z.boolean(),
});
export type ServersView = z.infer<typeof serversViewSchema>;

/* -------------------------------- /profile -------------------------------- */

/** "not_found" means the same as in playerLookupSchema (schemas.ts). */
export const profileLookupSchema = z.discriminatedUnion("status", [
	z.object({
		player: playerCardSchema,
		profile: z.object({
			/** The newest badges the player owns, at most 4. */
			badges: z.array(
				z.object({ image: z.string().nullable(), name: z.string() })
			),
			badgesOwned: z.number().int(),
			guild: z.object({ name: z.string(), tag: z.string() }).nullable(),
			/** Null: never played on the servers. */
			hoursPlayed: z.number().nullable(),
			/** "Titan+" or the staff role. Null: neither. */
			title: z.string().nullable(),
			xpForNextLevel: z.number().int(),
			xpIntoLevel: z.number().int(),
		}),
		status: z.literal("ok"),
	}),
	z.object({ player: z.null(), status: z.literal("not_found") }),
]);
export type ProfileLookup = z.infer<typeof profileLookupSchema>;
