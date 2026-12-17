// StAC bans and IP bans in game (#673): `admin.anticheat.*`, `admin.ban
// {withIp}`, `admin.ip.*`, the `ipbans` section and the purge job. Addresses
// are from the documentation range 192.0.2.0/24.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	BanModel,
	GameEventModel,
	IpBanModel,
	mongoose,
	ServerLogModel,
	UserModel,
} from "@hype/db";
import { ANTICHEAT_BANS_PER_SERVER_PER_HOUR } from "@hype/game-contract";

import type { App } from "../../../app";
import { upsertStaff } from "../../admin/staff";
import { createSimServer, type SimServer } from "../testing/sim";
import { ipBanHash, joinIp, publicIp, purgeEndedIpBans } from "./ip-bans";
import {
	ADMIN,
	banPayload,
	heartbeat,
	MOD,
	OTHER,
	PLAYER,
	resetServerAdmin,
	resultOf,
	setSiteRole,
	setupServerAdmin,
	staffed,
	userIdOf,
} from "./testing";

const IP = "192.0.2.10";
const OTHER_IP = "192.0.2.77";
/** A line the moderator logged in game. */
const MOD_LINE = /^"Mod<2>/;
/** The staff log line of an in-game unban. */
const UNBAN_LINE = / unbanned "/;
const REASON =
	"[StAC] Banned for silent aim after 10 detections. Demo file: auto-1.dem";

let app: App;
beforeAll(async () => {
	app = await setupServerAdmin();
});
beforeEach(resetServerAdmin);

/** Reconnect a player with a public address in the join record. */
function connectFrom(sim: SimServer, steamId: string, ip: string, at?: number) {
	sim.connect(steamId, "Cheater", at);
	const row = sim.outbox.at(-1);
	if (row) {
		row.payload.ip = ip;
	}
}

async function ipbans(sim: SimServer) {
	const res = await sim.request("GET", "/bootstrap");
	const text = await res.text();
	const body = JSON.parse(text) as {
		sections: { ipbans: { hashes: Record<string, number>; salt: string } };
	};
	return { ...body.sections.ipbans, text };
}

const send = async (
	sim: SimServer,
	type: string,
	steamId: string | null,
	payload: Record<string, unknown>
) => {
	const row = sim.emit(type, steamId, payload);
	return resultOf(sim, await sim.flush(), row);
};

/** Everything staff read in game, in the log or on Discord must be IP-free. */
async function expectNoIpInLogs(ip: string) {
	const logs = await ServerLogModel.find().lean();
	expect(JSON.stringify(logs)).not.toContain(ip);
	const rows = await GameEventModel.find().lean();
	expect(
		JSON.stringify(rows.map((r) => [r.result, r.extra, r.message]))
	).not.toContain(ip);
}

describe("admin.anticheat.ban", () => {
	test("a StAC ban is a website ban with the reason, the IP and a staff log", async () => {
		const sim = await staffed(app);
		connectFrom(sim, OTHER, IP);
		const r = await send(sim, "admin.anticheat.ban", OTHER, {
			minutes: 1440,
			reason: REASON,
			targetName: "Cheater",
		});
		expect(r.status).toBe("applied");
		expect(r.result).toMatchObject({ capped: false, permanent: false });

		const ban = await BanModel.findOne({ steamId: OTHER }).lean();
		expect(ban?.reason).toBe(REASON);
		expect(ban?.bannedById).toBeUndefined();
		expect(ban?.lengthSeconds).toBe(86_400);
		const row = await IpBanModel.findOne({ banId: ban?._id }).lean();
		expect(row).toMatchObject({ ip: IP, source: "stac", steamId: OTHER });
		const user = await UserModel.findOne({ steamId: OTHER }).lean();
		expect(user).toMatchObject({ banned: true, banReason: REASON });
		const log = await ServerLogModel.findOne({ name: "StAC" }).lean();
		expect(log?.message).toContain("silent aim");
		expect(log?.message).toContain("auto-1.dem");
		await expectNoIpInLogs(IP);

		// Other official servers get the salted hash, never the address.
		const second = await createSimServer(app, { name: "Titan 2" });
		for (const server of [sim, second]) {
			// biome-ignore lint/performance/noAwaitInLoops: one simulated server at a time
			const { hashes, salt, text } = await ipbans(server);
			expect(hashes[ipBanHash(salt, IP)]).toBe(
				Math.floor((ban?.expiresAt?.getTime() ?? 0) / 1000)
			);
			expect(text).not.toContain(IP);
		}
		expect((await ipbans(sim)).salt).not.toBe((await ipbans(second)).salt);
	});

	test("permanent is capped to 7 days, a missing prefix is added, withIp false bans no IP", async () => {
		const sim = await staffed(app);
		connectFrom(sim, OTHER, IP);
		const r = await send(sim, "admin.anticheat.ban", OTHER, {
			minutes: 0,
			reason: "Bhop hack",
			withIp: false,
		});
		expect(r.result).toMatchObject({ capped: true });
		const ban = await BanModel.findOne({ steamId: OTHER }).lean();
		expect(ban?.reason).toBe("[StAC] Bhop hack");
		expect(ban?.lengthSeconds).toBe(7 * 86_400);
		expect(await IpBanModel.countDocuments()).toBe(0);
	});

	test("a private join address still bans the account, without an IP ban", async () => {
		const sim = await staffed(app);
		const r = await send(sim, "admin.anticheat.ban", PLAYER, {
			minutes: 60,
			reason: REASON,
		});
		expect(r.status).toBe("applied");
		expect(await IpBanModel.countDocuments()).toBe(0);
	});

	test("one server writes at most 20 StAC bans an hour", async () => {
		const sim = await staffed(app);
		connectFrom(sim, OTHER, IP);
		await sim.flush();
		const sample = await GameEventModel.findOne({
			steamId: OTHER,
			type: "session.start",
		}).lean();
		const now = new Date();
		await GameEventModel.insertMany(
			Array.from({ length: ANTICHEAT_BANS_PER_SERVER_PER_HOUR }, (_, i) => ({
				...sample,
				_id: undefined,
				class: "admin",
				eventId: `${sim.installId}:${9000 + i}`,
				receivedAt: new Date(now.getTime() - 120_000),
				seq: 9000 + i,
				status: "applied",
				type: i % 2 ? "admin.anticheat.ban" : "admin.anticheat.ipban",
			}))
		);
		const r = await send(sim, "admin.anticheat.ban", OTHER, {
			minutes: 60,
			reason: REASON,
		});
		expect(r).toMatchObject({ code: "RATE_LIMITED", status: "rejected" });
		expect(await BanModel.countDocuments()).toBe(0);
	});

	test("a community server may not send StAC bans and gets no IP bans", async () => {
		const sim = await createSimServer(app, { trust: "community" });
		connectFrom(sim, OTHER, IP);
		const r = await send(sim, "admin.anticheat.ban", OTHER, {
			minutes: 60,
			reason: REASON,
		});
		expect(r.status).toBe("rejected");
		expect(await ipbans(sim)).toMatchObject({ hashes: {}, salt: "" });
	});
});

describe("admin.anticheat.ipban", () => {
	test("the unverified-SteamID fallback bans the IP only", async () => {
		const sim = await staffed(app);
		const r = await send(sim, "admin.anticheat.ipban", null, {
			ip: IP,
			minutes: 0,
			reason: REASON,
		});
		expect(r).toMatchObject({ result: { capped: true }, status: "applied" });
		expect(await BanModel.countDocuments()).toBe(0);
		expect(await IpBanModel.findOne().lean()).toMatchObject({
			ip: IP,
			source: "stac",
		});
		await expectNoIpInLogs(IP);
		const event = await GameEventModel.findOne({
			type: "admin.anticheat.ipban",
		}).lean();
		// The payload holds the address: dropped after a day.
		expect(event?.payloadUntil).toBeInstanceOf(Date);
	});

	test("LAN and Steam relay addresses are refused", async () => {
		const sim = await staffed(app);
		const r = await send(sim, "admin.anticheat.ipban", null, {
			ip: "169.254.3.4",
			minutes: 60,
			reason: REASON,
		});
		expect(r).toMatchObject({ code: "BAD_IP", status: "rejected" });
		expect(publicIp("10.0.0.1")).toBeNull();
		expect(publicIp("100.72.0.1")).toBeNull();
		expect(publicIp("::1")).toBeNull();
		expect(publicIp("0:0:0:0:0:0:0:1")).toBeNull();
		expect(publicIp("198.18.0.1")).toBeNull();
		expect(publicIp("nonsense")).toBeNull();
		expect(publicIp(` ${IP} `)).toBe(IP);
		expect(publicIp("2001:DB8::1")).toBeNull();
	});
});

describe("staff IP bans in game", () => {
	test("admin.ban withIp bans both, and lifting the account ban frees the IP", async () => {
		const sim = await staffed(app);
		connectFrom(sim, OTHER, IP);
		await sim.flush();
		const r = await send(
			sim,
			"admin.ban",
			MOD,
			banPayload(OTHER, 60, { withIp: true })
		);
		expect(r.status).toBe("applied");
		const row = await IpBanModel.findOne().lean();
		expect(row).toMatchObject({ ip: IP, source: "game", steamId: OTHER });
		expect(Object.keys((await ipbans(sim)).hashes)).toHaveLength(1);
		await expectNoIpInLogs(IP);

		await BanModel.updateOne(
			{ _id: row?.banId },
			{ $set: { revokedAt: new Date() } }
		);
		expect((await ipbans(sim)).hashes).toEqual({});
	});

	test("admin.ban without withIp stays account only", async () => {
		const sim = await staffed(app);
		connectFrom(sim, OTHER, IP);
		await sim.flush();
		await send(sim, "admin.ban", MOD, banPayload(OTHER));
		expect(await BanModel.countDocuments()).toBe(1);
		expect(await IpBanModel.countDocuments()).toBe(0);
	});

	test("admin.ip.ban needs the ban right and is capped", async () => {
		const sim = await staffed(app);
		const payload = { ip: IP, minutes: 0, name: "Mod", reason: "Ban evasion" };
		const denied = await send(sim, "admin.ip.ban", PLAYER, payload);
		expect(denied).toMatchObject({ code: "FORBIDDEN", status: "rejected" });
		const ok = await send(sim, "admin.ip.ban", MOD, payload);
		expect(ok).toMatchObject({ result: { capped: true }, status: "applied" });
		const row = await IpBanModel.findOne().lean();
		expect(row).toMatchObject({
			ip: IP,
			reason: "Ban evasion",
			source: "game",
		});
		expect(row?.bannedById).toBeDefined();
		await expectNoIpInLogs(IP);
	});

	test("staff limited to some servers ban the account only, never an IP", async () => {
		const sim = await staffed(app);
		await upsertStaff(await userIdOf(MOD), MOD, {
			expiresAt: null,
			flags: "deo:10",
			nickname: "Mod",
			role: "mod",
			servers: [sim.serverId],
		});
		connectFrom(sim, OTHER, IP);
		await sim.flush();
		const r = await send(
			sim,
			"admin.ban",
			MOD,
			banPayload(OTHER, 60, { withIp: true })
		);
		expect(r.status).toBe("applied");
		const ban = await BanModel.findOne({ steamId: OTHER }).lean();
		expect(ban?.servers).toEqual([sim.serverId]);
		expect(await IpBanModel.countDocuments()).toBe(0);
		const alone = await send(sim, "admin.ip.ban", MOD, {
			ip: IP,
			minutes: 60,
			name: "Mod",
			reason: "Ban evasion",
		});
		expect(alone).toMatchObject({
			code: "OUTSIDE_STAFF_SCOPE",
			status: "rejected",
		});
		expect(await IpBanModel.countDocuments()).toBe(0);
		expect((await ipbans(sim)).hashes).toEqual({});
	});

	test("admin.ip.unban lifts the actor's own IP bans only", async () => {
		const sim = await createSimServer(app, {});
		sim.connect(MOD, "Mod", sim.now() - 150);
		sim.connect(ADMIN, "Admin", sim.now() - 150);
		await heartbeat(sim, 4);
		await setSiteRole(MOD, "mod");
		await setSiteRole(ADMIN, "admin");
		const mine = await send(sim, "admin.ip.ban", ADMIN, {
			ip: IP,
			minutes: 60,
			reason: "mine",
		});
		expect(mine).toMatchObject({ status: "applied" });
		await send(sim, "admin.ip.ban", MOD, {
			ip: OTHER_IP,
			minutes: 60,
			reason: "theirs",
		});
		const unban = (ip: string, by = ADMIN) =>
			send(sim, "admin.ip.unban", by, { ip });
		expect(await unban(IP, MOD)).toMatchObject({ code: "FORBIDDEN" });
		expect(await unban(IP)).toMatchObject({
			result: { revoked: 1 },
			status: "applied",
		});
		expect(await unban(IP)).toMatchObject({ code: "NOT_BANNED" });
		expect(await unban(OTHER_IP)).toMatchObject({ code: "WEB_UNBAN_REQUIRED" });
		const { hashes, salt } = await ipbans(sim);
		expect(Object.keys(hashes)).toEqual([ipBanHash(salt, OTHER_IP)]);
		await expectNoIpInLogs(IP);
	});
});

describe("join records and the purge", () => {
	test("joinIp reads official servers only, newest first", async () => {
		const official = await staffed(app);
		const community = await createSimServer(app, {
			name: "Community",
			trust: "community",
		});
		connectFrom(official, OTHER, IP);
		await official.flush();
		connectFrom(community, OTHER, OTHER_IP);
		await community.flush();
		expect(await joinIp(OTHER, { now: new Date() })).toBe(IP);
		const later = new Date(Date.now() + 25 * 3_600_000);
		expect(await joinIp(OTHER, { now: later })).toBeNull();
	});

	test("ended bans are deleted after 30 days, running ones stay", async () => {
		const now = new Date();
		const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
		const ban = await BanModel.create({
			permanent: true,
			reason: "x",
			revokedAt: days(-31),
			steamId: OTHER,
		});
		const ranOut = await BanModel.create({
			expiresAt: days(-31),
			permanent: false,
			reason: "x",
			steamId: OTHER,
		});
		const base = { ip: IP, source: "staff" as const };
		await IpBanModel.create([
			{ ...base, expiresAt: days(-31), reason: "old" },
			{ ...base, expiresAt: days(5), reason: "lifted", revokedAt: days(-31) },
			{ ...base, banId: ban._id, reason: "linked" },
			// No end of their own: the ban ran out, or its row is gone.
			{ ...base, banId: ranOut._id, reason: "ban ran out" },
			{ ...base, banId: new mongoose.Types.ObjectId(), reason: "ban gone" },
			{ ...base, expiresAt: days(-29), reason: "recent" },
			{ ...base, expiresAt: days(5), reason: "running" },
		]);
		expect(await purgeEndedIpBans(now)).toBe(5);
		const left = await IpBanModel.find().sort({ reason: 1 }).lean();
		expect(left.map((r) => r.reason)).toEqual(["recent", "running"]);
	});

	test("a logged command keeps no address, however many it holds", async () => {
		const sim = await staffed(app);
		for (const message of [
			`"Mod<2><[U:1:1]><>" console command (sm_rcon addip 0 ${IP})`,
			`"Mod<2><[U:1:1]><>" banned "x" (minutes "0") (reason "same as ${IP} and ${OTHER_IP}")`,
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one event at a time keeps the order
			const r = await send(sim, "admin.log", MOD, { kind: "action", message });
			expect(r?.status).toBe("applied");
		}
		const logs = await ServerLogModel.find({ message: MOD_LINE })
			.sort({ message: 1 })
			.lean();
		expect(logs.map((l) => l.message)).toEqual([
			'"Mod<2><[U:1:1]><>" banned "x" (minutes "0") (reason "same as [address] and [address]")',
			'"Mod<2><[U:1:1]><>" console command (sm_rcon addip 0 [address])',
		]);
		await expectNoIpInLogs(OTHER_IP);
		// The game events view keeps these rows 400 days: no address there either.
		const rows = await GameEventModel.find({ type: "admin.log" }).lean();
		expect(rows.map((r) => r.payload?.message).sort()).toEqual(
			logs.map((l) => l.message)
		);
	});

	test("admin.ban and admin.unban rows and logs keep no address, applied or refused", async () => {
		const sim = await staffed(app);
		const reason = `alt of ${IP}, also on ${OTHER_IP}:27015`;
		const hidden = "alt of [address], also on [address]:27015";
		const banned = await send(
			sim,
			"admin.ban",
			MOD,
			banPayload(PLAYER, 60, { reason })
		);
		expect(banned).toMatchObject({ status: "applied" });
		expect((await BanModel.findOne().lean())?.reason).toBe(hidden);
		const refused = await send(
			sim,
			"admin.ban",
			PLAYER,
			banPayload(MOD, 60, { reason })
		);
		expect(refused).toMatchObject({ code: "FORBIDDEN", status: "rejected" });
		await setSiteRole(MOD, "admin");
		const unban = { name: "Mod", reason, targetSteamId: PLAYER };
		expect(await send(sim, "admin.unban", MOD, unban)).toMatchObject({
			result: { revoked: 1 },
			status: "applied",
		});
		const rows = await GameEventModel.find({
			type: { $in: ["admin.ban", "admin.unban"] },
		}).lean();
		expect(
			rows.map((r) => [r.type, r.status, r.payload?.reason]).sort()
		).toEqual([
			["admin.ban", "applied", hidden],
			["admin.ban", "rejected", hidden],
			["admin.unban", "applied", hidden],
		]);
		expect(JSON.stringify(rows)).not.toContain(IP);
		const logs = await ServerLogModel.find({ message: UNBAN_LINE }).lean();
		expect(logs).toHaveLength(1);
		expect(logs[0]?.message).toEndWith(` unbanned "${PLAYER}" (${hidden})`);
		await expectNoIpInLogs(IP);
		await expectNoIpInLogs(OTHER_IP);
	});
});
