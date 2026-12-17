// server-admin: IP bans (#673), shared by the game events and the staff
// pages: which rows are in force, the `ipbans` server section, the IP of a
// player's join record and the writes. The address itself stays in `ip_bans`
// (staff pages only): logs, Discord posts and event results name the row id.
import { createHash } from "node:crypto";
import { isIPv4 } from "node:net";

import type { IpBanSource } from "@hype/contracts/ip-bans";
import {
	BanModel,
	GameEventModel,
	GameServerModel,
	IpBanModel,
	type mongoose,
} from "@hype/db";
import {
	ADMIN_INGAME_BAN_MAX_MINUTES,
	IPBAN_HASH_LENGTH,
	IPBANS_SECTION_MAX,
	type IpBansSection,
} from "@hype/game-contract";
import { log } from "evlog";
import type { z } from "zod";

import type { EventCtx } from "../core/registry";
import type { ClientSession, GameServerCtx, ObjectId } from "../core/types";
import { toUnix } from "./util";

const HOUR_MS = 3_600_000;
/** `session.start` payloads (with the IP) are kept this long. */
const JOIN_RECORD_MS = 24 * HOUR_MS;

/** LAN, loopback, carrier NAT, test network and Steam relay (169.254) ranges: never one person. */
const PRIVATE_V4 =
	/^(?:0|10|127|22[4-9]|2[3-5]\d)\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.168\.|^198\.1[89]\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./;

/** The address when it is a public one worth banning, else null. TF2 is IPv4 only. */
export function publicIp(raw: string): string | null {
	const ip = raw.trim();
	return isIPv4(ip) && !PRIVATE_V4.test(ip) ? ip : null;
}

/** Every IPv4 address: four groups of 1 to 3 digits, no digit around them. */
const IPV4_IN_TEXT = /(?<!\d)\d{1,3}(?:\.\d{1,3}){3}(?!\d)/g;

/**
 * A text without addresses (titan-admin's IpBans_Redact does the same): a
 * reason is shown to the player and kept in the staff log and on Discord.
 */
export const hideIps = (text: string): string =>
	text.replace(IPV4_IN_TEXT, "[address]");

/**
 * The copy of an event payload its `GameEvent` row keeps (admin events are
 * kept 400 days): every text without addresses. The handler gets the payload
 * as sent.
 */
export const hidePayloadIps = (
	payload: Record<string, unknown>
): Record<string, unknown> =>
	Object.fromEntries(
		Object.entries(payload).map(([key, value]) => [
			key,
			typeof value === "string" ? hideIps(value) : value,
		])
	);

/** `ipbans` hash of an IP for one server's salt (titan-admin computes the same). */
export function ipBanHash(salt: string, ip: string): string {
	return createHash("sha256")
		.update(`${salt}|${ip}`)
		.digest("hex")
		.slice(0, IPBAN_HASH_LENGTH);
}

/**
 * Pipeline stages that keep the IP bans in force: not lifted, not run out,
 * and for a player's ban only while that ban itself is in force.
 */
export function activeIpBanStages(now: Date): mongoose.PipelineStage[] {
	return [
		{
			$match: {
				$or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
				revokedAt: { $exists: false },
			},
		},
		{
			$lookup: {
				as: "ban",
				foreignField: "_id",
				from: BanModel.collection.name,
				localField: "banId",
			},
		},
		{
			$match: {
				$or: [
					{ banId: { $exists: false } },
					{
						ban: {
							$elemMatch: {
								$or: [{ permanent: true }, { expiresAt: { $gt: now } }],
								revokedAt: { $exists: false },
							},
						},
					},
				],
			},
		},
	];
}

/** Sorts rows without an end after every dated one. */
const NO_END = new Date(8_640_000_000_000_000);

/**
 * The `ipbans` section: active IP bans, for servers with the admin capability
 * only. Over the cap, staff bans and the longest ones go first, the
 * anti-cheat's 7-day ones last.
 */
export async function ipBansSectionBody(
	server: GameServerCtx,
	now = new Date()
): Promise<z.infer<typeof IpBansSection>> {
	if (!server.capabilities.includes("admin")) {
		return { hashes: {}, salt: "" };
	}
	const salt = String(server._id);
	const found = await IpBanModel.aggregate<{ expiresAt?: Date; ip: string }>([
		...activeIpBanStages(now),
		{
			$project: {
				createdAt: 1,
				end: { $ifNull: ["$expiresAt", NO_END] },
				expiresAt: 1,
				ip: 1,
				stac: { $eq: ["$source", "stac"] },
			},
		},
		{ $sort: { stac: 1, end: -1, createdAt: -1 } },
		{ $limit: IPBANS_SECTION_MAX + 1 },
	]);
	const rows = found.slice(0, IPBANS_SECTION_MAX);
	if (found.length > rows.length) {
		log.warn({
			action: "ipbans.section.capped",
			max: IPBANS_SECTION_MAX,
			server: String(server._id),
		});
	}
	const hashes: Record<string, number> = {};
	for (const row of rows) {
		const end = toUnix(row.expiresAt) ?? 0;
		const key = ipBanHash(salt, row.ip);
		const known = hashes[key];
		// Two bans of one address: permanent (0) wins, else the later end.
		hashes[key] =
			known === undefined ? end : known && end && Math.max(known, end);
	}
	return { hashes, salt };
}

/**
 * The public IP of a player's newest join record (last 24 h), on one server
 * or on any official one. Null when there is none or it is a private address.
 */
export async function joinIp(
	steamId: string,
	{
		now,
		serverId,
		session,
	}: { now: Date; serverId?: ObjectId; session?: ClientSession }
): Promise<string | null> {
	const filter: Record<string, unknown> = {
		"payload.ip": { $exists: true, $ne: "" },
		receivedAt: { $gte: new Date(now.getTime() - JOIN_RECORD_MS) },
		serverId: serverId ?? {
			$in: await GameServerModel.distinct("_id", { trust: "official" }),
		},
		steamId,
		type: "session.start",
	};
	const row = await GameEventModel.findOne(filter, { payload: 1 })
		.sort({ receivedAt: -1 })
		.session(session ?? null)
		.lean<{ payload?: { ip?: unknown } } | null>();
	return publicIp(String(row?.payload?.ip ?? ""));
}

export interface NewIpBan {
	banId?: ObjectId | string;
	bannedById?: ObjectId | string;
	createdAt: Date;
	/** Every IP ban ends: an address changes hands. */
	expiresAt: Date;
	ip: string;
	reason: string;
	serverId?: ObjectId;
	source: IpBanSource;
	steamId?: string;
}

/** Write an IP ban row and return its id. */
export async function createIpBan(
	row: NewIpBan,
	session: ClientSession
): Promise<string> {
	const [doc] = await IpBanModel.create([row], { session });
	return String(doc?._id);
}

/** Ban the IP of the target's join record on this server with their account ban. */
export async function banJoinIp(
	ctx: EventCtx,
	ban: Omit<NewIpBan, "createdAt" | "ip" | "serverId"> & { steamId: string }
): Promise<boolean> {
	const ip = await joinIp(ban.steamId, {
		now: ctx.receivedAt,
		serverId: ctx.server._id,
		session: ctx.session,
	});
	if (!ip) {
		return false;
	}
	await createIpBan(
		{ ...ban, createdAt: ctx.occurredAt, ip, serverId: ctx.server._id },
		ctx.session
	);
	return true;
}

/**
 * `admin.ban` with `withIp`: also ban the join address. Returns the log note.
 * An IP ban reaches every server: a ban `scoped` to some servers bans none.
 */
export async function banStaffJoinIp(
	ctx: EventCtx,
	p: { reason: string; targetSteamId: string; withIp?: boolean },
	ban: Pick<NewIpBan, "bannedById" | "banId" | "expiresAt">,
	scoped: boolean
): Promise<string> {
	if (p.withIp && scoped) {
		return " [without IP: limited to some servers]";
	}
	const banned =
		p.withIp &&
		(await banJoinIp(ctx, {
			...ban,
			reason: p.reason,
			source: "game",
			steamId: p.targetSteamId,
		}));
	return banned ? " [with IP]" : "";
}

/** In-game length rules (§9.3 item 7): at most 7 days, longer is a website action. */
export function inGameLength(at: Date, requested: number) {
	const capped = requested === 0 || requested > ADMIN_INGAME_BAN_MAX_MINUTES;
	const minutes = capped ? ADMIN_INGAME_BAN_MAX_MINUTES : requested;
	return {
		capped,
		expiresAt: new Date(at.getTime() + minutes * 60_000),
		minutes,
	};
}

/** How long an ended IP ban is kept for staff to look back at. */
export const IP_BAN_KEEP_DAYS = 30;

/** Delete IP bans that ended more than `IP_BAN_KEEP_DAYS` ago (daily job). */
export async function purgeEndedIpBans(now = new Date()): Promise<number> {
	const cutoff = new Date(now.getTime() - IP_BAN_KEEP_DAYS * 24 * HOUR_MS);
	const ended = await IpBanModel.aggregate<{ _id: ObjectId }>([
		{ $match: { banId: { $exists: true } } },
		{
			$lookup: {
				as: "ban",
				foreignField: "_id",
				from: BanModel.collection.name,
				localField: "banId",
			},
		},
		{
			$match: {
				$or: [
					{ ban: { $size: 0 } },
					{ "ban.revokedAt": { $lt: cutoff } },
					{ "ban.expiresAt": { $lt: cutoff }, "ban.permanent": { $ne: true } },
				],
			},
		},
		{ $project: { _id: 1 } },
	]);
	const res = await IpBanModel.deleteMany({
		$or: [
			{ revokedAt: { $lt: cutoff } },
			{ expiresAt: { $lt: cutoff } },
			{ _id: { $in: ended.map((r) => r._id) } },
		],
	});
	return res.deletedCount;
}
