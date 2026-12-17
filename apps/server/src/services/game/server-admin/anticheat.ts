// server-admin: StAC anti-cheat bans (#673).
//
// `admin.anticheat.ban` turns a StAC ban into a website `Ban` like an in-game
// staff ban (same cap, user mirror, session revoke, renewal stop, trade
// cleanup, ban email) with the reason prefixed `[StAC]`, no issuing staff
// member and, by default, the player's IP. `admin.anticheat.ipban` is StAC's
// fallback for a client without a verified SteamID: IP only. There is no
// actor to vet, so both share one hourly limit per server and every ban is
// posted to staff.
import { BanModel, GameEventModel, ServerLogModel } from "@hype/db";
import {
	ANTICHEAT_BANS_PER_SERVER_PER_HOUR,
	ANTICHEAT_REASON_PREFIX,
	adminAnticheatBan,
	adminAnticheatIpBan,
} from "@hype/game-contract";

import { requestRenewalStop } from "../../commerce/renewal-stops";
import { emailBanNotice } from "../../email/triggers";
import { type EventCtx, registerEvent } from "../core/registry";
import { assertTargetWasHere, mirrorUserBan } from "./bans";
import {
	banJoinIp,
	createIpBan,
	hideIps,
	inGameLength,
	publicIp,
} from "./ip-bans";
import { postAdminDiscord } from "./notify";
import { toUnix } from "./util";

const HOUR_MS = 3_600_000;

function stacReason(raw: string): string {
	const reason = hideIps(raw);
	return reason.startsWith(ANTICHEAT_REASON_PREFIX)
		? reason
		: `${ANTICHEAT_REASON_PREFIX} ${reason}`.slice(0, 256);
}

/** Runaway detection or forged token: one server writes only so many StAC bans. */
async function assertUnderHourlyLimit(ctx: EventCtx): Promise<void> {
	const recent = await GameEventModel.countDocuments({
		_id: { $ne: ctx.gameEventId },
		class: "admin",
		receivedAt: { $gte: new Date(ctx.receivedAt.getTime() - HOUR_MS) },
		serverId: ctx.server._id,
		status: "applied",
		type: { $in: [adminAnticheatBan.type, adminAnticheatIpBan.type] },
	}).session(ctx.session);
	if (recent >= ANTICHEAT_BANS_PER_SERVER_PER_HOUR) {
		ctx.reject("RATE_LIMITED", "Too many StAC bans from this server");
	}
}

/** Staff log row (name "StAC") and the staff Discord post. Never holds an IP. */
async function tellStaff(ctx: EventCtx, text: string): Promise<void> {
	await ServerLogModel.create(
		[
			{
				hostname: ctx.server.name,
				message: `"StAC <><>" ${text}`,
				name: "StAC",
				status: "optional",
			},
		],
		{ session: ctx.session }
	);
	ctx.afterCommit(async () => {
		await postAdminDiscord("StAC ban", `StAC ${text} on ${ctx.server.name}`);
	});
}

export function registerAnticheatEvents(): void {
	registerEvent(adminAnticheatBan, async (ctx, p, session) => {
		const { steamId } = ctx;
		if (!steamId) {
			return ctx.reject("NO_PLAYER", "StAC bans need the banned player");
		}
		await assertTargetWasHere(ctx, steamId);
		await assertUnderHourlyLimit(ctx);
		const at = ctx.occurredAt;
		const { capped, expiresAt, minutes } = inGameLength(at, p.minutes);
		const reason = stacReason(p.reason);
		const [ban] = await BanModel.create(
			[
				{
					createdAt: at,
					expiresAt,
					lengthSeconds: minutes * 60,
					permanent: false,
					reason,
					steamId,
					userId: ctx.userId ?? undefined,
				},
			],
			{ session }
		);
		if (!ban) {
			return ctx.retry("BAN_NOT_CREATED");
		}
		const { note, userId } = await mirrorUserBan(
			steamId,
			{ expiresAt, reason },
			at,
			session
		);
		if (userId) {
			await requestRenewalStop({ banId: ban._id, userId }, session);
			ctx.afterCommit(() =>
				emailBanNotice({ banId: ban._id, expiresAt, reason, userId })
			);
		}
		const ipBanned =
			p.withIp &&
			(await banJoinIp(ctx, {
				banId: ban._id,
				expiresAt,
				reason,
				source: "stac",
				steamId,
			}));
		const name = p.targetName ? ` (${p.targetName})` : "";
		await tellStaff(
			ctx,
			`banned "${steamId}"${name}${ipBanned ? " and their IP address" : ""} for ${minutes} minutes (${reason})${note}`
		);
		ctx.touch(steamId, "bans");
		ctx.audit({
			ipBanned,
			...(capped ? { requestedMinutes: p.minutes } : {}),
		});
		return {
			banId: String(ban._id),
			capped,
			expiresAt: toUnix(expiresAt),
			permanent: false,
		};
	});

	registerEvent(adminAnticheatIpBan, async (ctx, p, session) => {
		const ip = publicIp(p.ip);
		if (!ip) {
			return ctx.reject("BAD_IP", "Only public addresses can be banned");
		}
		await assertUnderHourlyLimit(ctx);
		const { capped, expiresAt, minutes } = inGameLength(
			ctx.occurredAt,
			p.minutes
		);
		const reason = stacReason(p.reason);
		const ipBanId = await createIpBan(
			{
				createdAt: ctx.occurredAt,
				expiresAt,
				ip,
				reason,
				serverId: ctx.server._id,
				source: "stac",
			},
			session
		);
		await tellStaff(
			ctx,
			`banned the IP address of an unverified player for ${minutes} minutes (${reason}) [IP ban ${ipBanId}]`
		);
		ctx.audit({ ipBanId, ...(capped ? { requestedMinutes: p.minutes } : {}) });
		return { capped, expiresAt: toUnix(expiresAt), ipBanId };
	});
}
