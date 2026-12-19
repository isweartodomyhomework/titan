// Game-server registry + plugin tokens, and integration config. Staff whose
// grant is limited to some servers see, edit and rotate only those, and do
// not register new ones (docs/game/STAFF-SYNC.md).

import {
	GameServerModel,
	RconCommandModel,
	SERVERS_CONFIG_KEY,
	ServersConfigModel,
} from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { Hono } from "hono";
import { z } from "zod";
import {
	type AppEnv,
	badRequest,
	HttpError,
	notFound,
	requireRole,
	validate,
} from "../../../lib/http";
import { idempotent } from "../../../lib/idempotency";
import { describe } from "../../../lib/route-meta";
import { staffActorOf } from "../../../lib/staff-audit";
import { logStaffAction } from "../../../services/admin/logs";
import {
	assertEveryServerScope,
	assertServersWithinScope,
	staffServerScope,
} from "../../../services/admin/server-scope";
import { assertDevTrustAllowed } from "../../../services/servers/dev-trust";
import {
	getServersConfig,
	isDiscordWebhookUrl,
} from "../../../services/servers/discord";
import { toGameServerDto } from "../../../services/servers/dto";
import { byPlace, staffPlace } from "../../../services/servers/format";
import {
	forgetServerTokens,
	rotateServerToken,
	TOKEN_GRACE_SECONDS,
} from "../../../services/servers/game";
import { serverLabel } from "../../../services/servers/live";
import { toLiveStatusDto } from "../../../services/servers/live-state/admin";
import { loadLive } from "../../../services/servers/live-state/store";
import { registrySponsors } from "../../../services/servers/sponsored/admin";
import {
	configSchema,
	idParam,
	mask,
	serverPatchSchema,
	serverSchema,
} from "./shared";

export const registryRoutes = new Hono<AppEnv>()
	/* -------------------------------- registry ------------------------------ */
	.get("/registry", requireRole("admin"), async (c) => {
		const scope = await staffServerScope(staffActorOf(c));
		const servers = (
			await GameServerModel.find({}).select("+apiKeyHash").lean()
		).filter(scope.covers);
		const ids = servers.map((s) => s._id);
		const live = await loadLive(ids);
		const sponsors = await registrySponsors(ids);
		const now = new Date();
		const items = servers.map((s) => {
			const doc = live.get(String(s._id));
			return {
				...toGameServerDto(s),
				lastHeartbeatAt: isoOrNull(doc?.lastSeenAt ?? s.lastHeartbeatAt),
				live: toLiveStatusDto(doc, now),
				// The stored fields stay for the edit form; this is what the list shows.
				place: staffPlace(s, doc?.hostname),
				sponsor: sponsors.get(String(s._id)) ?? null,
			};
		});
		return c.json({
			items: items.toSorted((a, b) => byPlace(a.place, b.place)),
		});
	})
	.post(
		"/registry",
		describe({ status: 201 }),
		requireRole("admin"),
		idempotent(),
		validate("json", serverSchema),
		async (c) => {
			const body = c.req.valid("json");
			await assertEveryServerScope(staffActorOf(c));
			if (await GameServerModel.exists({ address: body.address })) {
				throw new HttpError(
					409,
					"SERVER_ADDRESS_TAKEN",
					"A server with this address already exists"
				);
			}
			const doc = await GameServerModel.create(body);
			const token = await rotateServerToken(doc._id);
			await logStaffAction(
				staffActorOf(c),
				`registered game server ${serverLabel(doc)} (${doc.address}, ${String(doc._id)}, trust ${doc.trust}) and issued its plugin token`
			);
			// The token was issued after `doc` was read.
			return c.json(
				{ server: { ...toGameServerDto(doc), hasToken: true }, token },
				201
			);
		}
	)
	.patch(
		"/registry/:id",
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", serverPatchSchema),
		async (c) => {
			const { id } = c.req.valid("param");
			const body = c.req.valid("json");
			await assertServersWithinScope(staffActorOf(c), [id]);
			if (
				body.address &&
				(await GameServerModel.exists({
					_id: { $ne: id },
					address: body.address,
				}))
			) {
				throw new HttpError(
					409,
					"SERVER_ADDRESS_TAKEN",
					"A server with this address already exists"
				);
			}
			if (body.address !== undefined || body.locked !== undefined) {
				// A dev server may not move to a public address or lose its lock.
				const current = await GameServerModel.findById(id)
					.select("address locked trust")
					.lean();
				if (current) {
					assertDevTrustAllowed({ ...current, ...body });
				}
			}
			const doc = await GameServerModel.findByIdAndUpdate(
				id,
				{ $set: body },
				{ returnDocument: "after", runValidators: true }
			).lean();
			if (!doc) {
				throw notFound("Server not found");
			}
			// Disabling or re-tiering a server must not wait for the token cache.
			forgetServerTokens(doc._id);
			await logStaffAction(
				staffActorOf(c),
				`updated game server ${serverLabel(doc)} (${String(doc._id)}): ${Object.keys(body).sort().join(", ")}`
			);
			return c.json(toGameServerDto(doc));
		}
	)
	.delete(
		"/registry/:id",
		requireRole("root"),
		idempotent(),
		validate("param", idParam),
		async (c) => {
			const doc = await GameServerModel.findOneAndDelete({
				_id: c.req.valid("param").id,
			}).lean();
			if (!doc) {
				throw notFound("Server not found");
			}
			forgetServerTokens(doc._id);
			// Nobody will ever claim them (#826).
			await RconCommandModel.deleteMany({ issued: false, serverId: doc._id });
			await logStaffAction(
				staffActorOf(c),
				`deleted game server ${serverLabel(doc)} (${doc.address}, ${String(doc._id)})`
			);
			return c.json({ ok: true });
		}
	)
	/**
	 * POST /registry/:id/token { revoke? } — rotate the plugin token (returned
	 * once). The old token keeps working for TOKEN_GRACE_SECONDS (deploy
	 * window) unless `revoke: true` (token compromised): then it stops at once.
	 */
	.post(
		"/registry/:id/token",
		requireRole("admin"),
		idempotent(),
		validate("param", idParam),
		validate("json", z.object({ revoke: z.boolean().optional() })),
		async (c) => {
			const { id } = c.req.valid("param");
			const { revoke } = c.req.valid("json");
			await assertServersWithinScope(staffActorOf(c), [id]);
			const token = await rotateServerToken(
				id,
				revoke ? 0 : TOKEN_GRACE_SECONDS
			);
			if (!token) {
				throw notFound("Server not found");
			}
			await logStaffAction(
				staffActorOf(c),
				`${revoke ? "revoked and rotated" : "rotated"} the plugin token of game server ${id}`
			);
			return c.json({ token });
		}
	)

	/* --------------------------------- config ------------------------------- */
	.get("/config", requireRole("root"), async (c) => {
		const config = await getServersConfig();
		return c.json({
			...config,
			mapRequestWebhookUrl: mask(config.mapRequestWebhookUrl),
			patchWebhookUrl: mask(config.patchWebhookUrl),
			seedWebhookUrl: mask(config.seedWebhookUrl),
		});
	})
	.put(
		"/config",
		requireRole("root"),
		idempotent(),
		validate("json", configSchema),
		async (c) => {
			const body = c.req.valid("json");
			for (const key of [
				"seedWebhookUrl",
				"mapRequestWebhookUrl",
				"patchWebhookUrl",
			] as const) {
				const value = body[key];
				if (value && !isDiscordWebhookUrl(value)) {
					throw badRequest(`${key} must be a Discord webhook URL`);
				}
			}
			const before = await ServersConfigModel.findOneAndUpdate(
				{ key: SERVERS_CONFIG_KEY },
				{ $set: body },
				{ upsert: true }
			).lean<Record<string, unknown> | null>();
			// Diff for the audit log; webhook URLs are secrets → "changed".
			const diff = Object.entries(body)
				.filter(([k, v]) => JSON.stringify(before?.[k]) !== JSON.stringify(v))
				.map(([k, v]) =>
					k.endsWith("WebhookUrl")
						? `${k} changed`
						: `${k} ${JSON.stringify(before?.[k] ?? null)} → ${JSON.stringify(v)}`
				);
			await logStaffAction(
				staffActorOf(c),
				`updated the servers config: ${diff.join(", ") || "no change"}`
			);
			return c.json({ ok: true });
		}
	);
