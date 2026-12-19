// GET /api/servers/admin/builds: the Titan build each game server reports and
// whether it is behind the published one (services/servers/builds.ts).
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole } from "../../../lib/http";
import { describe } from "../../../lib/route-meta";
import { listServerBuilds } from "../../../services/servers/builds";
import { staffPlaceShape } from "../../../services/servers/format";

const serverBuildSchema = z.object({
	...staffPlaceShape,
	dev: z.boolean(),
	enabled: z.boolean(),
	gameVersion: z.string().nullable(),
	id: z.string(),
	label: z.string(),
	lastSeenAt: z.string().nullable(),
	online: z.boolean(),
	pluginVersion: z.string().nullable(),
	reportedAt: z.string().nullable(),
	smVersion: z.string().nullable(),
	status: z.enum(["ahead", "behind", "current", "unpublished", "unreported"]),
});

const buildsSchema = z.object({
	published: z
		.object({
			commit: z.string(),
			required: z.boolean(),
			updatedAt: z.string().nullable(),
			version: z.string(),
		})
		.nullable(),
	servers: z.array(serverBuildSchema),
});

export const buildsRoutes = new Hono<AppEnv>().get(
	"/builds",
	describe({
		response: buildsSchema,
		summary: "Plugin build of every game server",
	}),
	requireRole("mod"),
	async (c) => c.json(await listServerBuilds())
);
