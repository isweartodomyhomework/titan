// The game part of the bot's backend API (/api/discord/bot/season, /servers,
// /profile, /contracts and /challenge from backend-progress.ts, and /guild,
// /item, /events, /inventory and /wallet from backend-world.ts): the shapes
// the game commands show, and the calls for them (backend.ts).
import { z } from "zod";

import { playerSchema, type Wanted } from "./backend-player";
import { type ProgressBackend, progressBackend } from "./backend-progress";
import { type WorldBackend, worldBackend } from "./backend-world";

/** One backend call: checked answer or a BackendError (backend.ts). */
export type Call = <T>(
	method: "GET" | "PUT" | "POST" | "DELETE",
	path: string,
	schema: z.ZodType<T>,
	about?: { body?: unknown; discordId?: string; idempotencyKey?: string }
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
				/** Where the machine runs ("VA"); absent from an older API. */
				place: z.string().optional(),
				players: z.number(),
				slots: z.number(),
			})
		)
		.max(25),
	/** False: the server check has not reached any server lately. */
	statusKnown: z.boolean(),
});
export type ServersView = z.infer<typeof serversSchema>;

/* --------------------------------- profile -------------------------------- */

const profileSchema = z.discriminatedUnion("status", [
	z.object({
		player: playerSchema,
		profile: z.object({
			/** The newest badges the player owns. */
			badges: z
				.array(z.object({ image: z.string().nullable(), name: z.string() }))
				.max(4),
			badgesOwned: z.number(),
			guild: z.object({ name: z.string(), tag: z.string() }).nullable(),
			/** Null: never played on the servers. */
			hoursPlayed: z.number().nullable(),
			/** "Titan+" or a staff role. */
			title: z.string().nullable(),
			xpForNextLevel: z.number().positive(),
			xpIntoLevel: z.number(),
		}),
		status: z.literal("ok"),
	}),
	// Also everything the asker may not see, as in a rank lookup (backend.ts).
	z.object({ status: z.literal("not_found") }),
]);
export type ProfileLookup = z.infer<typeof profileSchema>;

/* ---------------------------------- calls --------------------------------- */

export interface GameBackend extends ProgressBackend, WorldBackend {
	/** A player's profile by name, or behind a Discord account. */
	profile: (wanted: Wanted) => Promise<ProfileLookup>;
	/** The current season, its top players and the asker's own standing. */
	season: (discordId: string | null) => Promise<SeasonView>;
	/** Servers that are up, fullest first. */
	servers: () => Promise<ServersView>;
}

export function gameBackend(call: Call): GameBackend {
	const asker = (discordId: string | null) =>
		discordId === null ? {} : { discordId };
	return {
		...progressBackend(call),
		...worldBackend(call),
		profile: (wanted) =>
			"query" in wanted
				? call(
						"GET",
						`/profile?q=${encodeURIComponent(wanted.query)}`,
						profileSchema
					)
				: call("GET", `/profile?self=${wanted.self}`, profileSchema, {
						discordId: wanted.discordId,
					}),
		season: (discordId) =>
			call("GET", "/season", seasonSchema, asker(discordId)),
		servers: () => call("GET", "/servers", serversSchema),
	};
}
