// IP bans on the staff console (#673): who may ban an address or a player
// with their address, what lifting does, and that no audit text holds the
// address. Addresses are from the documentation ranges.
import { beforeAll, describe, expect, test } from "bun:test";
import type { IpBanListResponse, IpBanRow } from "@hype/contracts/ip-bans";
import {
	BanModel,
	GameEventModel,
	GameServerModel,
	IpBanModel,
	mongoose,
	ServerLogModel,
} from "@hype/db";

import type { SessionUser } from "../../testing/session-users";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();
const { getActiveBan } = await import("../../services/core/bans");
const { accountPlans } = await import(
	"../../services/core/account-data/policy"
);
const { ipBansSectionBody } = await import(
	"../../services/game/server-admin/ip-bans"
);

const REASON = "Came back on a new account";
const official = new mongoose.Types.ObjectId();

beforeAll(async () => {
	await Promise.all([IpBanModel.init(), GameServerModel.init()]);
	await GameServerModel.collection.insertOne({
		_id: official,
		name: "Test server",
		trust: "official",
	});
}, 60_000);

const json = async <T>(res: Response) => (await res.json()) as T;
const codeOf = async (res: Response) =>
	(await json<{ error: { code: string } }>(res)).error.code;

const list = async (
	status = "active",
	user: SessionUser = staff.admin
): Promise<IpBanRow[]> =>
	(
		await json<IpBanListResponse>(
			await call("GET", `/api/admin/ip-bans?status=${status}`, {
				user,
			})
		)
	).items;

const banIp = (ip: string, user: SessionUser = staff.admin, days = 30) =>
	call("POST", "/api/admin/ip-bans", {
		body: { expiresInDays: days, ip, reason: REASON },
		user,
	});

const banPlayer = (steamId: string, user: SessionUser = staff.mod, days = 3) =>
	call("POST", "/api/admin/ip-bans/player", {
		body: { expiresInDays: days, reason: REASON, steamId },
		user,
	});

const lift = (id: string, user: SessionUser) =>
	call("POST", `/api/admin/ip-bans/${id}/lift`, {
		body: { reason: "shared address" },
		user,
	});

let seq = 0;
/** A join record, as `session.start` leaves it. */
const joined = (steamId: string, ip: string, receivedAt = new Date()) => {
	seq += 1;
	return GameEventModel.collection.insertOne({
		eventId: `ip-ban-test-${seq}`,
		installId: "ip-ban-test",
		payload: { ip },
		receivedAt,
		seq,
		serverId: official,
		status: "applied",
		steamId,
		type: "session.start",
	});
};

/** Addresses game servers are told to refuse. */
const enforced = async () =>
	Object.keys(
		(
			await ipBansSectionBody({
				_id: official,
				capabilities: ["admin"],
			} as unknown as Parameters<typeof ipBansSectionBody>[0])
		).hashes
	).length;

describe("IP bans", () => {
	test("players see nothing, a moderator may not ban an address alone", async () => {
		const player = await makeUser("user");
		for (const path of [
			"/api/admin/ip-bans",
			"/api/admin/ip-bans?status=ended",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time keeps failures readable
			expect((await call("GET", path, { user: player })).status).toBe(403);
			expect((await call("GET", path, {})).status).toBe(401);
		}
		expect((await banIp("192.0.2.10", player)).status).toBe(403);
		expect((await banIp("192.0.2.10", staff.mod)).status).toBe(403);
		expect(await IpBanModel.countDocuments()).toBe(0);
	});

	test("an admin bans an address, game servers get it, lifting ends it", async () => {
		const before = await enforced();
		const res = await banIp("192.0.2.20");
		expect(res.status).toBe(200);
		const { id } = await json<{ id: string }>(res);
		const row = (await list()).find((r) => r.id === id);
		expect(row).toMatchObject({
			active: true,
			ip: "192.0.2.20",
			issuedBy: { id: staff.admin.id },
			player: null,
			reason: REASON,
			source: "staff",
		});
		// A moderator gets the row, not the address.
		expect((await list("active", staff.mod)).find((r) => r.id === id)).toEqual({
			...(row as IpBanRow),
			ip: null,
		});
		expect(await enforced()).toBe(before + 1);

		const refused = await lift(id, staff.mod);
		expect(refused.status).toBe(403);
		expect(await codeOf(refused)).toBe("NOT_ISSUER");
		expect((await lift(id, staff.root)).status).toBe(200);
		expect(await codeOf(await lift(id, staff.root))).toBe("IP_BAN_LIFTED");
		expect(await enforced()).toBe(before);
		expect((await list()).some((r) => r.id === id)).toBe(false);
		expect((await list("ended")).find((r) => r.id === id)).toMatchObject({
			active: false,
			liftedBy: { id: staff.root.id },
		});
	});

	test("private addresses, names and permanent bans of an address are refused", async () => {
		for (const ip of ["10.1.2.3", "192.168.0.4", "127.0.0.1", "169.254.1.1"]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request at a time keeps failures readable
			const res = await banIp(ip);
			expect(res.status).toBe(400);
			expect(await codeOf(res)).toBe("IP_NOT_PUBLIC");
		}
		expect((await banIp("titan.tf")).status).toBe(400);
		expect((await banIp("2001:db8::1")).status).toBe(400);
		expect((await banIp("192.0.2.21", staff.admin, 0)).status).toBe(400);
		expect((await banIp("192.0.2.21", staff.admin, 366)).status).toBe(400);
	});

	test("a moderator bans a player with their address; the account unban frees both", async () => {
		const player = await makeUser("user");
		const steamId = String(player.steamId);
		await joined(steamId, "192.0.2.30", new Date(Date.now() - 3_600_000));
		await joined(steamId, "192.0.2.31");
		const before = await enforced();
		const res = await banPlayer(steamId);
		expect(res.status).toBe(200);
		const { banId, ipBanId } = await json<{ banId: string; ipBanId: string }>(
			res
		);
		expect((await getActiveBan(steamId))?.reason).toBe(REASON);
		expect((await list()).find((r) => r.id === ipBanId)).toMatchObject({
			ip: "192.0.2.31",
			player: { person: { id: player.id }, steamId },
		});
		expect(await enforced()).toBe(before + 1);

		const unban = await call("POST", `/api/admin/users/${player.id}/unban`, {
			body: { reason: "appeal accepted" },
			user: staff.mod,
		});
		expect(unban.status).toBe(200);
		expect((await BanModel.findById(banId).lean())?.revokedAt).toBeDate();
		expect(await enforced()).toBe(before);
		expect((await list()).some((r) => r.id === ipBanId)).toBe(false);
	});

	test("lifting the address leaves the account banned", async () => {
		const player = await makeUser("user");
		const steamId = String(player.steamId);
		await joined(steamId, "192.0.2.40");
		const { ipBanId } = await json<{ ipBanId: string }>(
			await banPlayer(steamId)
		);
		expect((await lift(ipBanId, staff.mod)).status).toBe(200);
		expect((await list()).some((r) => r.id === ipBanId)).toBe(false);
		expect(await getActiveBan(steamId)).not.toBeNull();
	});

	test("no usable address or not allowed: nobody is banned", async () => {
		const player = await makeUser("user");
		const steamId = String(player.steamId);
		expect(await codeOf(await banPlayer(steamId))).toBe("NO_JOIN_IP");
		await joined(steamId, "10.0.0.5");
		expect(await codeOf(await banPlayer(steamId))).toBe("NO_JOIN_IP");
		expect(await getActiveBan(steamId)).toBeNull();

		await joined(String(staff.admin.steamId), "192.0.2.50");
		expect((await banPlayer(String(staff.admin.steamId))).status).toBe(403);
		expect((await banPlayer("76561190000000001")).status).toBe(404);
		expect(await getActiveBan(String(staff.admin.steamId))).toBeNull();
	});

	test("an address typed in a reason is taken out", async () => {
		const res = await call("POST", "/api/admin/ip-bans", {
			body: {
				expiresInDays: 1,
				ip: "192.0.2.60",
				reason: "Same as 192.0.2.61, evading",
			},
			user: staff.admin,
		});
		const { id } = await json<{ id: string }>(res);
		expect((await list()).find((r) => r.id === id)?.reason).toBe(
			"Same as [address], evading"
		);
	});

	test("the list runs newest first, or oldest first when asked", async () => {
		const first = (await json<{ id: string }>(await banIp("192.0.2.70"))).id;
		const second = (await json<{ id: string }>(await banIp("192.0.2.71"))).id;
		const order = (rows: IpBanRow[]) =>
			rows.map((r) => r.id).filter((id) => id === first || id === second);
		expect(order(await list())).toEqual([second, first]);
		expect(order(await list("active&sort=oldest"))).toEqual([first, second]);
		const bad = await call("GET", "/api/admin/ip-bans?sort=sideways", {
			user: staff.admin,
		});
		expect(bad.status).toBe(400);
	});

	test("an account export holds the player's own rows, not those of their bans", () => {
		const plan = accountPlans().find((p) => p.collection === "ip_bans");
		expect(plan).toMatchObject({
			mode: "delete",
			ownerSteam: ["steamId"],
			partyIds: [],
			partySteam: [],
		});
	});

	test("the staff log never holds an address", async () => {
		const logs = await ServerLogModel.find({}, { message: 1 }).lean();
		expect(logs.some((l) => l.message?.includes("IP ban"))).toBe(true);
		expect(logs.filter((l) => l.message?.includes("192.0.2."))).toEqual([]);
	});
});
