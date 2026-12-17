// The Discord bot's game routes, under /api/discord/bot (routes/discord.ts,
// which checks the bot's token first).
//
//   GET /bot/season    the current season, its top players, the asker's standing
//   GET /bot/servers   the game servers that are up
//   GET /bot/profile   a player's profile by name, or behind a Discord account
import { Hono } from "hono";
import { z } from "zod";

import { badRequest } from "../lib/errors";
import { type AppEnv, validate } from "../lib/http";
import { describe } from "../lib/route-meta";
import {
	profileLookupSchema,
	seasonViewSchema,
	serversViewSchema,
} from "../services/discord-bot/game-schemas";
import { profileLookup } from "../services/discord-bot/profile";
import {
	DISCORD_USER_HEADER,
	discordUserHeaderSchema,
} from "../services/discord-bot/schemas";
import { seasonView } from "../services/discord-bot/season";
import { serversView } from "../services/discord-bot/servers";

/** The asker is optional: without one the answer has the public part only. */
const askerHeader = discordUserHeaderSchema.partial();

const profileQuery = z.object({
	q: z.string().trim().min(1).max(64).optional(),
	self: z.enum(["true", "false"]).default("false"),
});

export const discordGameRoutes = (authNote: string, idNote: string) =>
	new Hono<AppEnv>()
		.get(
			"/season",
			describe({
				description: `${authNote} ${idNote} The current season, its top 5 players and, when the header names a linked Discord account, that player's own standing and next rewards. you.private true means the profile is private: the bot answers the asker only.`,
				response: seasonViewSchema,
				summary: "The current season for the Discord bot",
				tags: ["discord"],
			}),
			validate("header", askerHeader),
			async (c) =>
				c.json(await seasonView(c.req.valid("header")[DISCORD_USER_HEADER]))
		)
		.get(
			"/servers",
			describe({
				description: `${authNote} Listed game servers that are up, fullest first, at most 25. Join links are GET /api/servers/{id}/connect.`,
				response: serversViewSchema,
				summary: "Live game servers for the Discord bot",
				tags: ["discord"],
			}),
			async (c) => c.json(await serversView())
		)
		.get(
			"/profile",
			describe({
				description: `${authNote} ${idNote} A player's profile: the rank card of GET /api/discord/bot/players with playtime, guild, badges and the XP to the next level. With q the player is looked up by profile handle, SteamID or exact Steam name; without it the player is the one linked to the Discord account in the header, with the same self rule as GET /api/discord/bot/link. Everything the asker may not see answers status "not_found".`,
				response: profileLookupSchema,
				summary: "A player's profile for the Discord bot",
				tags: ["discord"],
			}),
			validate("header", askerHeader),
			validate("query", profileQuery),
			async (c) => {
				const discordId = c.req.valid("header")[DISCORD_USER_HEADER];
				const { q, self } = c.req.valid("query");
				if (q) {
					return c.json(await profileLookup({ query: q }));
				}
				if (!discordId) {
					throw badRequest("Name a player with q or the Discord header");
				}
				return c.json(
					await profileLookup({ discordId, self: self === "true" })
				);
			}
		);
