// Where an accepted Workshop item goes, and its price there (#1352).
//
//   GET  /api/workshop/destinations               live list + item categories
//   GET  /api/workshop/submissions/:id/placement  the pick (Shop when none)
//   PUT  /api/workshop/submissions/:id/placement  creator while pending, or mod
//
// POST /api/workshop/submissions takes the same `placement` at creation.
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	cacheFor,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	getPlacement,
	listDestinations,
	setPlacement,
} from "../../services/workshop/destinations";
import { actorOf, idParam, optionalActor } from "./schemas";

export const placementBody = z.object({
	currency: z.enum(["credits", "gems"]).nullable().default(null),
	destination: z.string().min(1).max(64),
	/** credits: cents; gems: whole gems. */
	price: z.number().int().min(0).max(100_000_000).default(0),
});

/** `placement` of a new submission's body, when it sent one (the rest is ./schemas). */
export const createPlacementBody = z.object({
	placement: placementBody.optional(),
});

export const destinationRoutes = new Hono<AppEnv>().get(
	"/",
	describe({ summary: "Where Workshop items can go, and their categories" }),
	async (c) => {
		cacheFor(c, 30);
		return c.json(await listDestinations());
	}
);

export const placementRoutes = new Hono<AppEnv>()
	.get(
		"/:id/placement",
		describe({ summary: "Where this item goes when accepted" }),
		validate("param", idParam),
		async (c) =>
			c.json(await getPlacement(c.req.valid("param").id, optionalActor(c)))
	)
	.put(
		"/:id/placement",
		describe({ summary: "Change where this item goes and its price" }),
		requireUser,
		rateLimit({ key: "workshop.placement", max: 30, windowMs: 3_600_000 }),
		idempotent(),
		validate("param", idParam),
		validate("json", placementBody),
		async (c) =>
			c.json(
				await setPlacement(
					actorOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	);
