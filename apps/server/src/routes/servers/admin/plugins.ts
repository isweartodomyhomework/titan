// The plugins of each game server (titantf/titan#690): mods see what each
// server last reported; admins switch plugins on and off. A switch is written
// to the list the server reads from the Game API and applies at the next map
// change. Core plugins are refused. Every switch is in the staff log.
import { type Context, Hono } from "hono";
import { z } from "zod";

import { type AppEnv, requireRole, validate } from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { logStaffAction } from "../../../services/admin/logs";
import { assertServersWithinScope } from "../../../services/admin/server-scope";
import { staffPlaceShape } from "../../../services/servers/format";
import {
	type LogSwitch,
	listPluginServers,
	PLUGIN_CORE,
	PLUGIN_LOCKED,
	PLUGIN_TEMPLATE,
	PLUGIN_UNKNOWN,
	serverPlugins,
	switchPlugin,
} from "../../../services/servers/plugins";
import { idParam } from "./shared";

const STATUSES = ["running", "failed", "disabled"] as const;

const summaryResponse = z.object({
	...staffPlaceShape,
	counts: z.record(z.enum(STATUSES), z.number().int()),
	enabled: z.boolean(),
	id: z.string(),
	offCount: z.number().int(),
	pending: z.number().int(),
	readAt: z.string().nullable(),
	readRevision: z.number().int().nullable(),
	reportedAt: z.string().nullable(),
	revision: z.number().int(),
	template: z.object({ id: z.string(), name: z.string() }).nullable(),
});
const listResponse = z.object({ items: z.array(summaryResponse) });
const pluginsResponse = z.object({
	plugins: z.array(
		z.object({
			core: z.boolean(),
			error: z.string(),
			file: z.string(),
			fromTemplate: z.boolean(),
			name: z.string(),
			pending: z.boolean(),
			status: z.enum(STATUSES).nullable(),
			switchable: z.boolean(),
			version: z.string(),
			wantedOff: z.boolean(),
		})
	),
	server: summaryResponse,
});

/** The staff log row of a switch, written in its transaction. */
const logAs =
	(c: Context<AppEnv>): LogSwitch =>
	(action, session) =>
		logStaffAction(staffActorOf(c), action, { session });

export const pluginRoutes = new Hono<AppEnv>()
	.get(
		"/plugins",
		describe({
			response: listResponse,
			summary: "Game servers with a summary of their last plugin report",
		}),
		requireRole("mod"),
		async (c) => c.json(await listPluginServers())
	)
	.get(
		"/plugins/:id",
		describe({
			response: pluginsResponse,
			summary: "The plugins of one game server and the ones switched off",
		}),
		requireRole("mod"),
		validate("param", idParam),
		async (c) => c.json(await serverPlugins(c.req.valid("param").id))
	)
	.post(
		"/plugins/:id/switch",
		describe({
			errors: [PLUGIN_CORE, PLUGIN_LOCKED, PLUGIN_TEMPLATE, PLUGIN_UNKNOWN],
			response: pluginsResponse,
			summary:
				"Switch a plugin on or off on one server (applies at the next map change)",
		}),
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate(
			"json",
			z.object({ file: z.string().trim().min(1).max(128), on: z.boolean() })
		),
		async (c) => {
			const { id } = c.req.valid("param");
			// Staff limited to some servers switch only on those.
			await assertServersWithinScope(staffActorOf(c), [id]);
			const { file, on } = c.req.valid("json");
			return c.json(await switchPlugin(id, file, on, logAs(c)));
		}
	);
