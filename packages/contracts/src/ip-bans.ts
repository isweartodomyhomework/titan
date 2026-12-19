// IP bans on the official game servers (titantf/titan#673): the address of a
// banned player, or one a staff member typed in. Shared by the API
// (/api/admin/ip-bans) and the staff console (/admin/ip-bans). The address
// is personal data: these answers are for staff only, the address for admins.
import { z } from "zod";

/** Where an IP ban came from: this page, `sm_banip` in game, or the anti-cheat. */
export const IP_BAN_SOURCES = ["staff", "game", "stac"] as const;
export type IpBanSource = (typeof IP_BAN_SOURCES)[number];

export const IP_BAN_SOURCE_TEXT: Record<IpBanSource, string> = {
	game: "In game",
	stac: "Anti-cheat",
	staff: "Website",
};

export const IP_BAN_STATUSES = ["active", "ended"] as const;
export type IpBanStatus = (typeof IP_BAN_STATUSES)[number];

/** Order of the staff IP ban list (GET /api/admin/ip-bans?sort=). */
export const IP_BAN_SORTS = ["newest", "oldest"] as const;
export type IpBanSort = (typeof IP_BAN_SORTS)[number];

export const IP_BAN_LIMITS = {
	/** An address changes hands, so a ban of only an address always ends. */
	maxDays: 365,
	/** Rows one page of the list holds, newest first. */
	maxRows: 500,
	minReason: 3,
} as const;

const reason = z.string().trim().min(IP_BAN_LIMITS.minReason).max(500);

/** POST /api/admin/ip-bans: ban an address alone. */
export const ipBanInputSchema = z.object({
	expiresInDays: z.number().int().min(1).max(IP_BAN_LIMITS.maxDays),
	/** TF2 is IPv4 only. */
	ip: z.ipv4(),
	reason,
});
export type IpBanInput = z.infer<typeof ipBanInputSchema>;

/** POST /api/admin/ip-bans/player: ban a player's account and their address. */
export const ipBanPlayerInputSchema = z.object({
	/**
	 * Length of the account ban, 0 = permanent. The address ends with it, or
	 * after `maxDays` at the latest.
	 */
	expiresInDays: z.number().int().min(0).max(3650),
	reason,
	/** SteamID in any format. */
	steamId: z.string().trim().min(1).max(64),
});
export type IpBanPlayerInput = z.infer<typeof ipBanPlayerInputSchema>;

export const ipBanPlayerResponse = z.object({
	banId: z.string(),
	ipBanId: z.string(),
	/** Staff vote a long ban opened. */
	reviewId: z.string().nullable(),
});
export type IpBanPlayerResponse = z.infer<typeof ipBanPlayerResponse>;

const person = z.object({
	avatar: z.string().nullable(),
	id: z.string(),
	name: z.string(),
});

export const ipBanRowSchema = z.object({
	/** In force now. */
	active: z.boolean(),
	createdAt: z.string(),
	/** Null only for rows from before every IP ban had an end. */
	expiresAt: z.string().nullable(),
	id: z.string(),
	/** Null for staff below admin, like the session IPs on a player's page. */
	ip: z.string().nullable(),
	/** Null: the anti-cheat. */
	issuedBy: person.nullable(),
	liftedAt: z.string().nullable(),
	liftedBy: person.nullable(),
	/** Player whose ban this address belongs to; null for an address alone. */
	player: z
		.object({ person: person.nullable(), steamId: z.string() })
		.nullable(),
	reason: z.string(),
	/** Game server it was made on; null = website. */
	serverName: z.string().nullable(),
	source: z.enum(IP_BAN_SOURCES),
});
export type IpBanRow = z.infer<typeof ipBanRowSchema>;

export const ipBanListResponse = z.object({
	items: z.array(ipBanRowSchema),
	/** Pass as `cursor` for the next page; null = the last page. */
	nextCursor: z.string().nullable(),
});
export type IpBanListResponse = z.infer<typeof ipBanListResponse>;
