// Inviting players to a guild: the search behind the invite dialog, and
// invite links (an end date, a use limit, a cancel button). Mounted under
// /api/guilds by ../guilds.ts (see the route list there). Rank checks and the
// guarded use count live in services/guilds/links.ts and invite-search.ts;
// sending an invite to one player stays POST /:tag/invites.

import {
	createGuildLinkSchema,
	guildInviteSearchQuerySchema,
	guildInviteSearchSchema,
	guildLinkCodeSchema,
	guildLinkJoinSchema,
	guildLinkPreviewSchema,
	guildLinkSchema,
	guildLinksSchema,
} from "@hype/contracts/guild-social";
import { guildOkSchema, guildTagSchema } from "@hype/contracts/guilds";
import { GUILD_RANK_LABELS as RANK } from "@hype/contracts/guilds-limits";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { searchGuildInvitees } from "../../services/guilds/invite-search";
import {
	cancelGuildLink,
	createGuildLink,
	joinByGuildLink,
	listGuildLinks,
	previewGuildLink,
} from "../../services/guilds/links";
import { actorOf, mutationLimit, tagParam } from "./shared";

const codeParam = z.object({ code: guildLinkCodeSchema });
const linkParam = z.object({ linkId: objectId, tag: guildTagSchema });

const OFFICER_ERRORS = [
	{ code: "GUILD_NOT_FOUND", status: 404 },
	{ code: "NOT_A_MEMBER", status: 403 },
	{ code: "GUILD_RANK_TOO_LOW", status: 403 },
] as const;

export const guildInviteRoutes = new Hono<AppEnv>()
	.get(
		"/invite-links/:code",
		describe({
			errors: [{ code: "GUILD_LINK_NOT_FOUND", status: 404 }],
			response: guildLinkPreviewSchema,
			summary: "The guild an invite link opens",
			tags: ["guilds"],
		}),
		// The code is the secret: nobody gets to try them out in bulk.
		rateLimit({ key: "guilds.link-preview", max: 60, windowMs: 60_000 }),
		validate("param", codeParam),
		async (c) =>
			c.json(
				await previewGuildLink(
					c.req.valid("param").code,
					c.get("user")?.id ?? null
				)
			)
	)
	.post(
		"/invite-links/:code/join",
		describe({
			errors: [
				{ code: "GUILD_LINK_NOT_FOUND", status: 404 },
				{ code: "ALREADY_MEMBER", status: 409 },
				{ code: "ALREADY_IN_GUILD", status: 409 },
				{ code: "GUILD_FULL", status: 409 },
			],
			response: guildLinkJoinSchema,
			summary: "Join a guild through an invite link",
			tags: ["guilds"],
		}),
		requireUser,
		mutationLimit("join"),
		idempotent(),
		validate("param", codeParam),
		async (c) =>
			c.json(await joinByGuildLink(actorOf(c), c.req.valid("param").code))
	)
	.get(
		"/:tag/invite-search",
		describe({
			errors: [...OFFICER_ERRORS],
			response: guildInviteSearchSchema,
			summary: `Find players to invite (${RANK.officer}, ${RANK.owner})`,
			tags: ["guilds"],
		}),
		requireUser,
		mutationLimit("invite-search", 60),
		validate("param", tagParam),
		validate("query", guildInviteSearchQuerySchema),
		async (c) =>
			c.json(
				await searchGuildInvitees(
					actorOf(c),
					c.req.valid("param").tag,
					c.req.valid("query").q
				)
			)
	)
	.get(
		"/:tag/links",
		describe({
			errors: [...OFFICER_ERRORS],
			response: guildLinksSchema,
			summary: `Invite links that still work (${RANK.officer}, ${RANK.owner})`,
			tags: ["guilds"],
		}),
		requireUser,
		validate("param", tagParam),
		async (c) =>
			c.json(await listGuildLinks(actorOf(c), c.req.valid("param").tag))
	)
	.post(
		"/:tag/links",
		describe({
			errors: [...OFFICER_ERRORS, { code: "GUILD_LINK_LIMIT", status: 409 }],
			response: guildLinkSchema,
			status: 201,
			summary: `Make an invite link (${RANK.officer}, ${RANK.owner})`,
			tags: ["guilds"],
		}),
		requireUser,
		mutationLimit("links", 10),
		idempotent(),
		validate("param", tagParam),
		validate("json", createGuildLinkSchema),
		async (c) =>
			c.json(
				await createGuildLink(
					actorOf(c),
					c.req.valid("param").tag,
					c.req.valid("json")
				),
				201
			)
	)
	.delete(
		"/:tag/links/:linkId",
		describe({
			errors: [...OFFICER_ERRORS],
			response: guildOkSchema,
			summary: `Cancel an invite link (${RANK.officer}, ${RANK.owner})`,
			tags: ["guilds"],
		}),
		requireUser,
		mutationLimit("links-cancel"),
		idempotent(),
		validate("param", linkParam),
		async (c) => {
			const { linkId, tag } = c.req.valid("param");
			await cancelGuildLink(actorOf(c), tag, linkId);
			return c.json({ ok: true as const });
		}
	);
