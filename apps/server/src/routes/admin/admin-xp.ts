// Admin XP (#1164) for staff. Mounted at /api/admin by ../admin.ts.
//
//   GET /admin-xp                    mod   every current staff member's summary, most XP first
//   GET /admin-xp/:userId?cursor=    mod   one staff member's summary and ledger rows, newest first
//
// Players only see the rank badge (profiles, staff list, in game); the
// per-source breakdown and the level are for staff.
import { ADMIN_RANKS, ADMIN_XP_SOURCES } from "@hype/contracts/admin-xp";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	notFound,
	objectId,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { adminXpLeaderboard, adminXpOf } from "../../services/admin-xp/summary";

const summarySchema = z.object({
	bySource: z.array(
		z.object({
			count: z.number().int(),
			source: z.enum(ADMIN_XP_SOURCES),
			xp: z.number().int(),
		})
	),
	level: z.number().int(),
	name: z.string(),
	nextLevelXp: z.number().int(),
	rank: z.enum(ADMIN_RANKS),
	rankName: z.string(),
	steamId: z.string().nullable(),
	today: z.object({ cap: z.number().int(), xp: z.number().int() }),
	userId: z.string(),
	xp: z.number().int(),
});

const eventRowSchema = z.object({
	createdAt: z.string(),
	id: z.string(),
	reason: z.string(),
	revoked: z.boolean(),
	source: z.enum(ADMIN_XP_SOURCES),
	sourceId: z.string(),
	where: z.string(),
	xp: z.number().int(),
});

const leaderboardSchema = z.array(summarySchema);

const detailSchema = z.object({
	events: z.array(eventRowSchema),
	nextCursor: z.string().optional(),
	summary: summarySchema,
});

const readLimit = rateLimit({
	key: "admin.admin-xp",
	max: 240,
	store: "memory",
	windowMs: 60_000,
});

export const adminXpRoutes = new Hono<AppEnv>()
	.get(
		"/admin-xp",
		describe({
			response: leaderboardSchema,
			summary:
				"Team levels: every current staff member's team XP, most XP first",
		}),
		requireRole("mod"),
		readLimit,
		async (c) => c.json(await adminXpLeaderboard())
	)
	.get(
		"/admin-xp/:userId",
		describe({
			errors: [{ code: "NOT_FOUND", status: 404 }],
			response: detailSchema,
			summary:
				"Team levels: one staff member's team XP by source and ledger rows",
		}),
		requireRole("mod"),
		readLimit,
		validate("param", z.object({ userId: objectId })),
		validate("query", z.object({ cursor: z.string().max(64).optional() })),
		async (c) => {
			const body = await adminXpOf(c.req.valid("param").userId, {
				cursor: c.req.valid("query").cursor,
			});
			if (!body) {
				throw notFound("User not found");
			}
			return c.json(body);
		}
	);
