// titan's staff on partner servers (titantf/titan#57): the signed
// `GET /api/partner/v1/staff` answers the site's staff with the flags they
// hold on titan's own servers, only for partner servers staff turned on, and
// a removed staff member drops out of the list.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	PARTNER_HEADERS,
	type PartnerStaff,
} from "@hype/contracts/partner-xp";
import {
	mongoose,
	PartnerServerModel,
	RoleGrantModel,
	UserModel,
} from "@hype/db";

import type { App } from "../../app";
import { ADMIN_GAME_FLAGS, upsertStaff } from "../admin/staff";
import {
	ADMIN,
	MOD,
	OTHER,
	PLAYER,
	resetServerAdmin,
	setupServerAdmin,
} from "../game/server-admin/testing";
import { newPartnerKey, partnerSignature, sha256Hex } from "./keys";
import { clearPartnerStaffCache } from "./titan-staff";

let app: App;

beforeAll(async () => {
	app = await setupServerAdmin();
}, 120_000);

beforeEach(async () => {
	await resetServerAdmin();
	await PartnerServerModel.deleteMany({});
	clearPartnerStaffCache();
});

interface Partner {
	id: string;
	key: string;
}

async function partner(titanStaff: boolean): Promise<Partner> {
	const id = new mongoose.Types.ObjectId();
	const { key, keyHash } = newPartnerKey(String(id));
	await PartnerServerModel.create({
		_id: id,
		keyHash,
		name: "Renown | MvM",
		titanStaff,
	});
	return { id: String(id), key };
}

/** The plugin's request: the empty payload signed with the key. */
async function getStaff(
	p: Partner,
	opts: { key?: string; skewS?: number } = {}
): Promise<{ body: PartnerStaff; status: number }> {
	const secret = (opts.key ?? p.key).slice(`tpk_${p.id}_`.length);
	const timestamp = String(Math.floor(Date.now() / 1000) + (opts.skewS ?? 0));
	const signature = partnerSignature({
		keyHash: sha256Hex(secret),
		partnerId: p.id,
		payload: "",
		timestamp,
	});
	const res = await app.request("/api/partner/v1/staff", {
		headers: {
			authorization: `Bearer tpk_${p.id}`,
			[PARTNER_HEADERS.signature]: signature,
			[PARTNER_HEADERS.timestamp]: timestamp,
		},
	});
	return { body: (await res.json()) as PartnerStaff, status: res.status };
}

async function user(steamId: string, name: string) {
	const doc = await UserModel.create({
		email: `${steamId}@test.invalid`,
		name,
		steamId,
	});
	return doc._id as mongoose.Types.ObjectId;
}

async function seedStaff() {
	const [adminId, modId, otherId] = await Promise.all([
		user(ADMIN, "Admin"),
		user(MOD, "Mod"),
		user(OTHER, "Scoped"),
		user(PLAYER, "Player"),
	]);
	await upsertStaff(adminId, ADMIN, {
		expiresAt: null,
		flags: "bcdefgjk:80",
		nickname: "Admin",
		role: "admin",
	});
	await upsertStaff(modId, MOD, {
		expiresAt: null,
		flags: "acdejko:50",
		nickname: "Mod",
		role: "mod",
	});
	// An admin whose grant is limited to titan's MvM servers.
	await RoleGrantModel.create({
		flags: "abcdefgjk",
		immunity: 80,
		servers: ["tag:mvm"],
		steamId: OTHER,
		userId: otherId,
	});
	await UserModel.updateOne({ _id: otherId }, { $set: { role: "admin" } });
	return { adminId };
}

describe("GET /api/partner/v1/staff", () => {
	test("answers staff and their titan flags when turned on", async () => {
		await seedStaff();
		const { body, status } = await getStaff(await partner(true));
		expect(status).toBe(200);
		expect(body.enabled).toBe(true);
		expect(body.refreshSeconds).toBeGreaterThan(0);
		const bySteamId = new Map(body.admins.map((a) => [a.steamId64, a]));
		// Admins get a to t like on titan's servers, mods keep their letters.
		expect(bySteamId.get(ADMIN)).toMatchObject({
			flags: ADMIN_GAME_FLAGS,
			immunity: 80,
			name: "Admin",
			role: "admin",
			steamId3: `[U:1:${BigInt(ADMIN) - 76_561_197_960_265_728n}]`,
		});
		expect(bySteamId.get(MOD)).toMatchObject({
			flags: "acdejko",
			immunity: 50,
			role: "mod",
		});
		// Limited grants and players give nothing on a partner server.
		expect(bySteamId.has(OTHER)).toBe(false);
		expect(bySteamId.has(PLAYER)).toBe(false);
		expect(body.admins.every((a) => !a.flags.includes("z"))).toBe(true);
	});

	test("is empty until staff turn titanStaff on", async () => {
		await seedStaff();
		const { body, status } = await getStaff(await partner(false));
		expect(status).toBe(200);
		expect(body).toMatchObject({ admins: [], enabled: false });
	});

	test("a removed staff member drops out of the list", async () => {
		const { adminId } = await seedStaff();
		const p = await partner(true);
		const before = (await getStaff(p)).body.admins.map((a) => a.steamId64);
		expect(before).toContain(ADMIN);
		await RoleGrantModel.deleteOne({ steamId: ADMIN });
		await UserModel.updateOne({ _id: adminId }, { $set: { role: "user" } });
		clearPartnerStaffCache();
		const after = (await getStaff(p)).body.admins.map((a) => a.steamId64);
		expect(after).not.toContain(ADMIN);
		expect(after).toContain(MOD);
	});

	test("refuses a wrong key, a stale clock and a revoked server", async () => {
		const p = await partner(true);
		const wrong = newPartnerKey(p.id).key;
		expect((await getStaff(p, { key: wrong })).status).toBe(401);
		expect((await getStaff(p, { skewS: -600 })).status).toBe(401);
		await PartnerServerModel.updateOne(
			{ _id: p.id },
			{ $set: { status: "revoked" } }
		);
		expect((await getStaff(p)).status).toBe(401);
	});

	test("a paused server still gets the list", async () => {
		await seedStaff();
		const p = await partner(true);
		await PartnerServerModel.updateOne(
			{ _id: p.id },
			{ $set: { status: "paused" } }
		);
		const { body, status } = await getStaff(p);
		expect(status).toBe(200);
		expect(body.admins.length).toBeGreaterThan(0);
	});
});
