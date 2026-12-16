// The Discord bot's game routes, under /api/discord/bot (routes/discord.ts,
// which checks the bot's token first).
//
//   GET /bot/season    the current season, its top players, the asker's standing
//   GET /bot/servers   the game servers that are up
import { Hono } from "hono";

import { type AppEnv, validate } from "../lib/http";
import { describe } from "../lib/route-meta";
import {
	seasonViewSchema,
	serversViewSchema,
} from "../services/discord-bot/game-schemas";
import {
	DISCORD_USER_HEADER,
	discordUserHeaderSchema,
} from "../services/discord-bot/schemas";
import { seasonView } from "../services/discord-bot/season";
import { serversView } from "../services/discord-bot/servers";

/** The asker is optional: without one the answer has the public part only. */
const askerHeader = discordUserHeaderSchema.partial();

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
		);
