// The game part of the bot's backend API (/api/discord/bot/season, /servers):
// the shapes the game commands show, and the calls for them (backend.ts).
import { z } from "zod";

/** One backend call: checked answer or a BackendError (backend.ts). */
export type Call = <T>(
	method: "GET" | "PUT" | "POST" | "DELETE",
	path: string,
	schema: z.ZodType<T>,
	about?: { body?: unknown; discordId?: string }
) => Promise<T>;

/* --------------------------------- season --------------------------------- */

const seasonSchema = z.object({
	season: z
		.object({
			active: z.boolean(),
			endsAt: z.string(),
			name: z.string(),
			number: z.number(),
		})
		.nullable(),
	top: z
		.array(
			z.object({
				countryCode: z.string().nullable(),
				level: z.number(),
				name: z.string(),
				rank: z.number(),
				xp: z.number(),
			})
		)
		.max(10),
	you: z
		.object({
			level: z.number(),
			name: z.string(),
			/** The next season level that gives a badge. Null: all earned. */
			nextBadge: z.object({ level: z.number() }).nullable(),
			/** The battle pass running now. Null: none. */
			pass: z
				.object({
					level: z.number(),
					maxLevel: z.number(),
					name: z.string(),
					nextReward: z
						.object({
							image: z.string().nullable(),
							level: z.number(),
							name: z.string(),
						})
						.nullable(),
				})
				.nullable(),
			private: z.boolean(),
			/** Null: no season XP yet. */
			rank: z.number().nullable(),
			xp: z.number(),
			xpForNextLevel: z.number(),
			xpIntoLevel: z.number(),
		})
		.nullable(),
});
export type SeasonView = z.infer<typeof seasonSchema>;

/* --------------------------------- servers -------------------------------- */

const serversSchema = z.object({
	online: z.number(),
	servers: z
		.array(
			z.object({
				bots: z.number(),
				countryCode: z.string().nullable(),
				id: z.string(),
				/** "Payload Badwater", or the mission in Mann vs. Machine. */
				map: z.string(),
				name: z.string(),
				players: z.number(),
				slots: z.number(),
			})
		)
		.max(25),
	/** False: the server check has not reached any server lately. */
	statusKnown: z.boolean(),
});
export type ServersView = z.infer<typeof serversSchema>;

/* ---------------------------------- calls --------------------------------- */

export interface GameBackend {
	/** The current season, its top players and the asker's own standing. */
	season: (discordId: string | null) => Promise<SeasonView>;
	/** Servers that are up, fullest first. */
	servers: () => Promise<ServersView>;
}

export function gameBackend(call: Call): GameBackend {
	const asker = (discordId: string | null) =>
		discordId === null ? {} : { discordId };
	return {
		season: (discordId) =>
			call("GET", "/season", seasonSchema, asker(discordId)),
		servers: () => call("GET", "/servers", serversSchema),
	};
}
