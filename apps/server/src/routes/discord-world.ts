// The Discord bot's world routes, under /api/discord/bot (routes/discord.ts,
// which checks the bot's token first). Public data only, no asker.
//
//   GET /bot/guild    a guild by tag: summary, top members, last week's score
//   GET /bot/item     an item by name or id, with its market numbers
//   GET /bot/events   the events on now and the next ones
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, validate } from "../lib/http";
import { describe } from "../lib/route-meta";
import { eventsView } from "../services/discord-bot/events";
import { guildView } from "../services/discord-bot/guild";
import { itemView } from "../services/discord-bot/item";
import {
	eventsViewSchema,
	guildViewSchema,
	itemLookupSchema,
} from "../services/discord-bot/world-schemas";

const tagQuery = z.object({ tag: z.string().trim().min(1).max(16) });
const itemQuery = z.object({ q: z.string().trim().min(1).max(64) });

export const discordWorldRoutes = (authNote: string) =>
	new Hono<AppEnv>()
		.get(
			"/guild",
			describe({
				description: `${authNote} A guild by tag, in any case (GET /api/guilds/{tag}): its summary, owner, top 5 members by XP and last week's guild contracts score. status "off": guilds are switched off on this site.`,
				response: guildViewSchema,
				summary: "A guild for the Discord bot",
				tags: ["discord"],
			}),
			validate("query", tagQuery),
			async (c) => c.json(await guildView(c.req.valid("query").tag))
		)
		.get(
			"/item",
			describe({
				description: `${authNote} A catalogue item by exact or partial name, ObjectId or legacy id, with its shop price and market numbers (GET /api/market/items/{ref}/summary) and the count of listings for credits. Prices are in cents. also: other names that matched.`,
				response: itemLookupSchema,
				summary: "An item and its market for the Discord bot",
				tags: ["discord"],
			}),
			validate("query", itemQuery),
			async (c) => c.json(await itemView(c.req.valid("query").q))
		)
		.get(
			"/events",
			describe({
				description: `${authNote} Approved events (GET /api/events/range): the ones on now, then the next ones of the coming 14 days, at most 8.`,
				response: eventsViewSchema,
				summary: "Events for the Discord bot",
				tags: ["discord"],
			}),
			async (c) => c.json(await eventsView())
		);
