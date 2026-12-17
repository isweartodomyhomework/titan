// Domain contract: server-admin, StAC anti-cheat bans and IP bans (#673).
//
// StAC bans through SourceMod (`BanClient(…, "stac")`, or `sm_addban` /
// `sm_banip` when it has no authorised client). `titan-admin` catches those
// calls and sends `admin.anticheat.*` instead of writing a local ban. Staff
// `sm_banip` becomes `admin.ban {withIp}` or `admin.ip.ban`. Every server gets
// the active IP bans back in the `ipbans` section as salted hashes.
//
// An IP address is personal data: events that carry one keep their payload
// for 24 h only, and no result, log line or Discord post repeats it.
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import {
	cleanString,
	ObjectIdString,
	optionalText,
	UnixSeconds,
} from "../common";
import { defineEvent, defineServerSection } from "../registry";
import { ADMIN_BAN_MAX_MINUTES, AdminBanResult } from "./server-admin";

/** Every StAC ban reason starts with this; the API adds it when missing. */
export const ANTICHEAT_REASON_PREFIX = "[StAC]";
/** StAC bans one server may write per rolling hour (a runaway detection or forged token). */
export const ANTICHEAT_BANS_PER_SERVER_PER_HOUR = 20;
/** Newest active IP bans sent in the `ipbans` section. */
export const IPBANS_SECTION_MAX = 500;
/** Hex characters of an `ipbans` hash (sha256 of `<salt>|<ip>`). */
export const IPBAN_HASH_LENGTH = 16;

/** The row stays for the audit, the payload (with the IP) for a day. */
const IP_PAYLOAD_RETENTION = { days: 400, payloadHours: 24 } as const;

const ip = z
	.string()
	.max(64)
	.regex(/^[0-9a-fA-F.:]+$/, "Invalid ip");
const minutes = z.number().int().min(0).max(ADMIN_BAN_MAX_MINUTES);
const reason = cleanString(256).refine(
	(s) => s.length > 0,
	"reason is required"
);

export const IpBanResult = z
	.object({
		/** The requested length was capped to `ADMIN_INGAME_BAN_MAX_MINUTES`. */
		capped: z.boolean().default(false),
		expiresAt: UnixSeconds.nullable(),
		ipBanId: ObjectIdString,
	})
	.strict();

export const adminAnticheatBan = defineEvent({
	class: "admin",
	description:
		"StAC banned the event's player. The player must be on the calling server now or less than 1 h ago, and a server may write at most 20 StAC bans per hour (`RATE_LIMITED`). Writes a website `Ban` without an issuing staff member and with the reason prefixed `[StAC]`; `withIp` also bans the public IP of the player's join record (`IpBan`, staff-only). Permanent or longer bans are capped to 7 days like in-game staff bans (`capped`). Mirrors the ban onto `User.banned*`, revokes web sessions, logs a `ServerLog` (name \"StAC\") and posts to the staff Discord webhook. Lifting the ban frees the SteamID and the IP.",
	domain: "server-admin",
	emitters: ["titan-admin"],
	limits: { perPlayerPerMinute: 2, perServerPerMinute: 10 },
	payload: z
		.object({
			/** `stac_ban_duration` in minutes; 0 = permanent. */
			minutes,
			/** StAC's ban reason (detection, and the demo name when StAC adds it). */
			reason,
			targetName: optionalText(64),
			/** Ban the player's IP as well (`titan_anticheat_ban_ip`). */
			withIp: z.boolean().default(true),
		})
		.strict(),
	result: AdminBanResult,
	type: "admin.anticheat.ban",
});

export const adminAnticheatIpBan = defineEvent({
	class: "admin",
	description:
		"StAC banned a client whose SteamID it could not verify (its `sm_addban` / `sm_banip` fallback): only the IP is banned, for at most 7 days, because an unverified SteamID may belong to someone else. Counts towards the server's 20 StAC bans per hour. Private addresses are `rejected BAD_IP`.",
	domain: "server-admin",
	emitters: ["titan-admin"],
	limits: { perServerPerMinute: 10 },
	payload: z.object({ ip, minutes, reason }).strict(),
	result: IpBanResult,
	retention: IP_PAYLOAD_RETENTION,
	serverScoped: true,
	type: "admin.anticheat.ipban",
});

export const adminIpBan = defineEvent({
	class: "admin",
	description:
		"In-game IP ban by the event's player (`sm_banip` with an address that is not exactly one connected player; a connected player gets `admin.ban {withIp}`). Needs the ban right on every server (an IP ban reaches them all; `OUTSIDE_STAFF_SCOPE` for staff limited to some), a session of at least 2 min and at most 10 IP bans per actor and hour. Capped to 7 days like `admin.ban`. Writes an `IpBan`; the staff log and Discord name it by id, never by address.",
	domain: "server-admin",
	emitters: ["titan-admin"],
	limits: { perPlayerPerMinute: 10, perServerPerMinute: 60 },
	payload: z.object({ ip, minutes, name: optionalText(64), reason }).strict(),
	result: IpBanResult,
	retention: IP_PAYLOAD_RETENTION,
	type: "admin.ip.ban",
});

export const adminIpUnban = defineEvent({
	class: "admin",
	description:
		"In-game IP unban by the event's player (`sm_unban <ip>`; needs the unban right). Lifts the IP bans the actor issued; a player's own ban stays. One issued by someone else or by StAC is lifted on the website (`WEB_UNBAN_REQUIRED`).",
	domain: "server-admin",
	emitters: ["titan-admin"],
	limits: { perPlayerPerMinute: 10, perServerPerMinute: 60 },
	payload: z
		.object({ ip, name: optionalText(64), reason: optionalText(256) })
		.strict(),
	result: z.object({ revoked: z.number().int().min(0) }).strict(),
	retention: IP_PAYLOAD_RETENTION,
	type: "admin.ip.unban",
});

export const IpBansSection = z
	.object({
		/**
		 * Hash (first 16 hex of sha256 of `<salt>|<ip>`) → ban end (unix
		 * seconds, 0 = permanent). Flat getter: `ipbans.hashes.<hash>`.
		 */
		hashes: z.record(z.string(), UnixSeconds),
		/** Per-server salt ("" when the server gets no IP bans). */
		salt: z.string(),
	})
	.strict();

export const ipBansSection = defineServerSection({
	description:
		"Active IP bans (`IpBan`, at most 500: staff bans and the longest first, StAC's last) as salted hashes, sent only to servers with the `admin` capability (official). `titan-admin` refuses a joining player whose IP hash is listed, also while the API is down (cached bootstrap).",
	domain: "server-admin",
	name: "ipbans",
	schema: IpBansSection,
});
