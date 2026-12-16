/**
 * The social side of guilds (/api/guilds/*, issue #688): the guild log
 * (events the server records as they happen), invite links and the invite
 * search. Request schemas the server validates with,
 * response schemas for the OpenAPI document, and the DTO types the web
 * reads. Rank rules are `guildCan` in ./guilds-limits.
 */
import { z } from "zod";

import { guildPlayerSchema, guildSummarySchema } from "./guilds";
import { historyItemSchema } from "./item-history";
import type { ItemQuality } from "./items";

const OBJECT_ID_RE = /^[a-f0-9]{24}$/iu;

/* ---------------------------------- log ----------------------------------- */

/**
 * What the log records, each when it happens (nothing is made up later):
 * founded, joined, left, kicked (by an officer or the owner), promoted and
 * demoted, owner (the guild was handed over), picked (a weekly contract),
 * contract_done (a picked contract finished its week with a medal), drop (a
 * member found or unboxed an item of GUILD_DROP_MIN_QUALITY or better).
 */
export const GUILD_EVENT_KINDS = [
	"founded",
	"joined",
	"left",
	"kicked",
	"promoted",
	"demoted",
	"owner",
	"picked",
	"contract_done",
	"drop",
] as const;
export type GuildEventKind = (typeof GUILD_EVENT_KINDS)[number];

/** Kinds about the week's contracts: members see them, the public does not. */
export const GUILD_MEMBER_EVENT_KINDS: readonly GuildEventKind[] = [
	"picked",
	"contract_done",
];

/** Items of this quality and above get a line in the finder's guild log. */
export const GUILD_DROP_MIN_QUALITY: ItemQuality = "Legendary";

/** How a member got a rare item: dropped while playing, or out of a chest. */
export const GUILD_DROP_HOWS = ["drop", "unbox"] as const;
export type GuildDropHow = (typeof GUILD_DROP_HOWS)[number];

/** How a player came in: an open guild, a request, an invite or a link. */
export const GUILD_JOIN_VIA = ["open", "request", "invite", "link"] as const;
export type GuildJoinVia = (typeof GUILD_JOIN_VIA)[number];

export const guildEventSchema = z.object({
	at: z.string(),
	/** Who did it, when someone else than `player` did (kick, promote, invite). */
	by: guildPlayerSchema.nullable(),
	/** Contract name (picked, contract_done). */
	contract: z.string().nullable(),
	/** The item of a drop line, and how the member got it. */
	drop: z
		.object({ how: z.enum(GUILD_DROP_HOWS), item: historyItemSchema })
		.nullable(),
	id: z.string(),
	kind: z.enum(GUILD_EVENT_KINDS),
	medal: z.enum(["bronze", "silver", "gold"]).nullable(),
	/** The player the line is about; null for guild-wide lines. */
	player: guildPlayerSchema.nullable(),
	via: z.enum(GUILD_JOIN_VIA).nullable(),
});
export type GuildEvent = z.infer<typeof guildEventSchema>;

export const guildActivityQuerySchema = z.object({
	/** Older than this event id (the `nextCursor` of the previous page). */
	cursor: z.string().regex(OBJECT_ID_RE).optional(),
	limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const guildActivitySchema = z.object({
	items: z.array(guildEventSchema),
	/** Cursor of the next (older) page; null at the end. */
	nextCursor: z.string().nullable(),
	/** The server clock of this answer. */
	now: z.string(),
});
export type GuildActivity = z.infer<typeof guildActivitySchema>;

/* ------------------------------ invite links ------------------------------ */

/** How long a new invite link works, in days. */
export const GUILD_LINK_DAYS = [1, 7, 30] as const;
/** Use limits offered for a new link (null: no limit until it ends). */
export const GUILD_LINK_USES = [1, 5, 10, 25, null] as const;
/** Links one guild may have open at once. */
export const GUILD_MAX_OPEN_LINKS = 10;
/** Highest use limit a link may have. */
export const GUILD_LINK_MAX_USES = 100;

export const createGuildLinkSchema = z.object({
	days: z
		.number()
		.int()
		.refine(
			(d) => (GUILD_LINK_DAYS as readonly number[]).includes(d),
			"Pick 1, 7 or 30 days"
		),
	/** null: anyone with the link until it ends (seats still cap it). */
	maxUses: z.number().int().min(1).max(GUILD_LINK_MAX_USES).nullable(),
});
export type CreateGuildLinkInput = z.input<typeof createGuildLinkSchema>;

/** The code part of /guilds/invite/<code>. */
export const guildLinkCodeSchema = z
	.string()
	.trim()
	.regex(/^[A-Za-z0-9]{8,16}$/u, "Not an invite link");

export const guildLinkSchema = z.object({
	by: guildPlayerSchema.nullable(),
	code: z.string(),
	createdAt: z.string(),
	expiresAt: z.string(),
	id: z.string(),
	maxUses: z.number().int().nullable(),
	uses: z.number().int(),
});
export type GuildLink = z.infer<typeof guildLinkSchema>;

export const guildLinksSchema = z.object({ items: z.array(guildLinkSchema) });
export type GuildLinks = z.infer<typeof guildLinksSchema>;

/** GET /api/guilds/invite-links/:code: what the link opens, for anyone. */
export const guildLinkPreviewSchema = z.object({
	expiresAt: z.string(),
	guild: guildSummarySchema.extend({ description: z.string() }),
	/** Uses left; null when the link has no limit. */
	usesLeft: z.number().int().nullable(),
	viewer: z.object({
		/** Tag of the viewer's guild; null when in none or signed out. */
		guildTag: z.string().nullable(),
		signedIn: z.boolean(),
	}),
});
export type GuildLinkPreview = z.infer<typeof guildLinkPreviewSchema>;

/** POST /api/guilds/invite-links/:code/join: the guild the player is now in. */
export const guildLinkJoinSchema = z.object({ tag: z.string() });
export type GuildLinkJoin = z.infer<typeof guildLinkJoinSchema>;

/* ----------------------------- invite search ------------------------------ */

export const guildInviteSearchQuerySchema = z.object({
	/** Name prefix or SteamID; empty lists people the officer follows. */
	q: z.string().trim().max(64).default(""),
});

export const guildInviteCandidateSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	/** free: can be invited; invited: has an open invite; in_guild: in a guild. */
	status: z.enum(["free", "invited", "in_guild"]),
	steamId: z.string(),
	userId: z.string(),
});
export type GuildInviteCandidate = z.infer<typeof guildInviteCandidateSchema>;

export const guildInviteSearchSchema = z.object({
	items: z.array(guildInviteCandidateSchema),
	/** search: matches of `q`; following: people the officer follows. */
	source: z.enum(["search", "following"]),
});
export type GuildInviteSearch = z.infer<typeof guildInviteSearchSchema>;
