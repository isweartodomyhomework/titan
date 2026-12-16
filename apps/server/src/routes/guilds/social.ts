// The social side of a guild's page: the guild log. Mounted under /api/guilds
// by ../guilds.ts (see the route list there). What a visitor may see is
// decided in services/guilds/activity.ts.

import {
	guildActivityQuerySchema,
	guildActivitySchema,
} from "@hype/contracts/guild-social";
import { Hono } from "hono";

import { type AppEnv, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { guildActivity } from "../../services/guilds/activity";
import { tagParam } from "./shared";

export const guildSocialRoutes = new Hono<AppEnv>().get(
	"/:tag/activity",
	describe({
		errors: [{ code: "GUILD_NOT_FOUND", status: 404 }],
		response: guildActivitySchema,
		summary: "The guild log, newest first (contract lines: members only)",
		tags: ["guilds"],
	}),
	validate("param", tagParam),
	validate("query", guildActivityQuerySchema),
	async (c) =>
		c.json(
			await guildActivity(
				c.req.valid("param").tag,
				c.get("user")?.id ?? null,
				c.req.valid("query")
			)
		)
);
