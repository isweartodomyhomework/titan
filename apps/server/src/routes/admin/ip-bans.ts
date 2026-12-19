// IP bans on the official game servers (services/admin/ip-bans.ts, #673).
// Mounted at /api/admin by ../admin.ts. The answers hold IP addresses:
// staff only. An admin may search by address (`q`), so one can be in a URL:
// request logs hide IPv4 addresses (lib/logging.ts).
//
//   GET  /ip-bans?status=active|ended&q=&sort=newest|oldest  mod  500 a page (addresses: admin)
//   POST /ip-bans                         admin  ban an address alone (1 to 365 days)
//   POST /ip-bans/player                  mod    ban a player's account and address
//   POST /ip-bans/:id/lift                mod    lift one: its issuer, or an admin
import { staffReasonSchema } from "@hype/contracts/admin";
import {
	IP_BAN_SORTS,
	IP_BAN_STATUSES,
	ipBanInputSchema,
	ipBanListResponse,
	ipBanPlayerInputSchema,
	ipBanPlayerResponse,
} from "@hype/contracts/ip-bans";
import { UserModel } from "@hype/db";
import { tryToSteamId64 } from "@hype/db/lib/steamid";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	notFound,
	rateLimit,
	requireRole,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import {
	banIpFromWebsite,
	banPlayerWithIp,
	liftIpBan,
	listIpBans,
} from "../../services/admin/ip-bans";
import {
	actorOf,
	assertCanModerate,
	idParam,
	type TargetUser,
	targetLabel,
} from "./shared";

const listQuery = z.object({
	cursor: z.string().max(512).optional(),
	/** Reason, SteamID, player or issuer name; the start of an address (admin). */
	q: z.string().trim().max(64).optional(),
	sort: z.enum(IP_BAN_SORTS).default("newest"),
	status: z.enum(IP_BAN_STATUSES).default("active"),
});

const banLimit = rateLimit({ key: "admin.ip-ban", max: 30, windowMs: 60_000 });

export const ipBanRoutes = new Hono<AppEnv>()
	.get(
		"/ip-bans",
		describe({
			response: ipBanListResponse,
			summary:
				"IP bans in force, or ended in the last 30 days (staff only; `ip` is null below admin)",
		}),
		requireRole("mod"),
		validate("query", listQuery),
		async (c) => {
			const { cursor, q, sort, status } = c.req.valid("query");
			return c.json(await listIpBans(status, actorOf(c), { cursor, q, sort }));
		}
	)
	.post(
		"/ip-bans",
		describe({
			errors: [{ code: "IP_NOT_PUBLIC", status: 400 }],
			response: z.object({ id: z.string() }),
			summary: "Ban an IP address alone from the official servers (logged)",
		}),
		requireRole("admin"),
		banLimit,
		idempotent(),
		validate("json", ipBanInputSchema),
		async (c) => c.json(await banIpFromWebsite(actorOf(c), c.req.valid("json")))
	)
	.post(
		"/ip-bans/player",
		describe({
			errors: [
				{ code: "NO_JOIN_IP", status: 409 },
				{ code: "NOT_FOUND", status: 404 },
			],
			response: ipBanPlayerResponse,
			summary: "Ban a player's account and the IP address of their last join",
		}),
		requireRole("mod"),
		banLimit,
		idempotent(),
		validate("json", ipBanPlayerInputSchema),
		async (c) => {
			const { expiresInDays, reason, steamId: raw } = c.req.valid("json");
			const steamId = tryToSteamId64(raw);
			const target = steamId
				? await UserModel.findOne(
						{ steamId },
						{ name: 1, role: 1, steamId: 1 }
					).lean<TargetUser | null>()
				: null;
			if (!(target && steamId)) {
				throw notFound("No player with this SteamID");
			}
			assertCanModerate(c, target);
			const id = String(target._id);
			return c.json(
				await banPlayerWithIp(actorOf(c), {
					expiresInDays,
					reason,
					target: { id, label: targetLabel(target, id), steamId },
				})
			);
		}
	)
	.post(
		"/ip-bans/:id/lift",
		describe({
			errors: [
				{ code: "IP_BAN_NOT_FOUND", status: 404 },
				{ code: "IP_BAN_LIFTED", status: 409 },
				{ code: "NOT_ISSUER", status: 403 },
			],
			response: z.object({ ok: z.literal(true) }),
			summary: "Lift an IP ban; a player's own ban stays (logged)",
		}),
		requireRole("mod"),
		banLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", staffReasonSchema),
		async (c) => {
			await liftIpBan(
				actorOf(c),
				c.req.valid("param").id,
				c.req.valid("json").reason
			);
			return c.json({ ok: true as const });
		}
	);
