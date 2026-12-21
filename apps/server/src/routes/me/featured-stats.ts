// /api/me/featured-stats: the stats the signed-in player pins in their
// profile hero (#963). Shapes, the list of stats and the default set are
// @hype/contracts/featured-stats; everyone's view of a hero is
// GET /api/social/profiles/:steamId/featured-stats.
//
//   GET  /    your choice, the stats privacy locks, every value now   signed in
//   PUT  /    body { stats: [...keys] } (none: the default set)        signed in
//
// Every route acts on the session's own account: no route takes a user id.

import {
	FEATURED_STAT_KEYS,
	FEATURED_STATS_MAX,
	type FeaturedStatsSettings,
} from "@hype/contracts/featured-stats";
import { noQuerySchema } from "@hype/contracts/tf2-shared/query";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	featuredStatsSettings,
	saveFeaturedStats,
} from "../../services/social/featured-stats";
import { actorOf } from "../social/context";

const MINUTE_MS = 60_000;
const tags = ["me"];

const keySchema = z.enum(FEATURED_STAT_KEYS as [string, ...string[]]);

export const featuredStatTileSchema = z.object({
	key: keySchema,
	label: z.string(),
	unit: z.enum([
		"count",
		"days",
		"hours",
		"level",
		"rank",
		"ratio",
		"rating",
		"speed",
	]),
	value: z.number(),
});

export const featuredStatsViewSchema = z.object({
	picked: z
		.boolean()
		.describe("False when the tiles are the default set (nothing picked)"),
	tiles: z
		.array(featuredStatTileSchema)
		.max(FEATURED_STATS_MAX)
		.describe("In the player's order; stats with no value are left out"),
});

const settingsSchema = z.object({
	locked: z
		.array(keySchema)
		.describe("Stats your privacy settings hide: they can't be featured"),
	stats: z
		.array(keySchema)
		.describe("Your choice in order; empty means the default set"),
	values: z
		.record(z.string(), z.number().nullable())
		.describe("Every stat's value now; null where you have none"),
	view: featuredStatsViewSchema,
});

/**
 * Shape only; the list's own rules (each once, known, not private) are
 * checked by the service, so the answer can name the keys at fault.
 */
const saveSchema = z.strictObject({
	stats: z.array(z.string().min(1).max(32)).max(FEATURED_STATS_MAX),
});

export const FEATURED_STATS_RATE_LIMITS = {
	read: {
		key: "me.featured-stats.read",
		max: 60,
		store: "memory",
		windowMs: MINUTE_MS,
	},
	write: {
		key: "me.featured-stats.write",
		max: 120,
		store: "mongo",
		windowMs: 60 * MINUTE_MS,
	},
} as const;

export const featuredStatsRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			description:
				"Your featured stats: the saved choice in order (empty: the default set), the stats your privacy settings lock, what your hero shows and every stat's live value for the picker.",
			errors: [{ code: "VALIDATION_ERROR", status: 400 }],
			response: settingsSchema,
			summary: "Your featured stats",
			tags,
		}),
		requireUser,
		rateLimit(FEATURED_STATS_RATE_LIMITS.read),
		validate("query", noQuerySchema),
		async (c) => {
			const body: FeaturedStatsSettings = await featuredStatsSettings(
				currentUser(c).id,
				actorOf(c)
			);
			return c.json(body);
		}
	)
	.put(
		"/",
		describe({
			description: `Replaces your featured stats: at most ${FEATURED_STATS_MAX} keys, each once, in the order the hero shows them. None is the default set. Only the choice is saved; values are always read live. An unknown key, a repeat or more than ${FEATURED_STATS_MAX} is 400 VALIDATION_ERROR, a stat your privacy settings hide is 403 STAT_PRIVATE; both name the keys in details.keys and save nothing.`,
			errors: [
				{ code: "VALIDATION_ERROR", status: 400 },
				{
					code: "STAT_PRIVATE",
					description: "Hidden by your privacy settings; `details.keys`",
					status: 403,
				},
				{ code: "RATE_LIMITED", status: 429 },
			],
			response: settingsSchema,
			summary: "Save your featured stats",
			tags,
		}),
		requireUser,
		rateLimit(FEATURED_STATS_RATE_LIMITS.write),
		idempotent({ required: false }),
		validate("json", saveSchema),
		async (c) => {
			const body: FeaturedStatsSettings = await saveFeaturedStats(
				currentUser(c).id,
				c.req.valid("json").stats,
				actorOf(c)
			);
			return c.json(body);
		}
	);
