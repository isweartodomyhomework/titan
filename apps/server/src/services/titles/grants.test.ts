// Titles as items (#945): a title key's store item is made once, a grant
// makes one copy and one notice and is idempotent, and a revoke ends the
// copy, unequips it and tells nobody.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	InventoryItemModel,
	ItemDropModel,
	ItemHistoryModel,
	LoadoutSlotModel,
	NotificationModel,
	StoreItemModel,
	TitleGrantModel,
} = await import("@hype/db");
await import("../../services");
const {
	activeTitleKeys,
	ensureGrant,
	ensureTitleDefinition,
	findTitleDefinition,
	revokeGrant,
} = await import("./grants");
const { makePlayer } = await import("./testing");

const ADMIN = { color: "#e7b53b", key: "role.admin", text: "Admin" };
const MOD = { color: "#3b9be7", key: "role.mod", text: "Mod" };

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("ensureTitleDefinition", () => {
	test("makes a free, untradable title item once", async () => {
		const def = await ensureTitleDefinition(ADMIN);
		expect(def).toMatchObject({
			function: "E7B53B",
			name: "Title: Admin",
			titleKey: "role.admin",
			type: "Player Title",
		});
		const item = await StoreItemModel.findById(def._id).lean();
		expect(item).toMatchObject({
			isGiftable: false,
			isMarketable: false,
			isTradable: false,
			price: 0,
		});
		const again = await ensureTitleDefinition({ ...ADMIN, color: "000000" });
		expect(String(again._id)).toBe(String(def._id));
		expect(again.function).toBe("E7B53B");
		expect(
			await StoreItemModel.countDocuments({ titleKey: "role.admin" })
		).toBe(1);
	});

	test("refuses a bad colour or an unknown key", async () => {
		await expect(
			ensureTitleDefinition({ ...ADMIN, color: "gold" })
		).rejects.toMatchObject({ code: "TITLE_DEFINITION_INVALID" });
		await expect(
			ensureTitleDefinition({ ...ADMIN, key: "Admin" })
		).rejects.toMatchObject({ code: "TITLE_KEY_UNKNOWN" });
	});
});

describe("ensureGrant", () => {
	test("one copy, one open grant and one notice, however often", async () => {
		const def = await ensureTitleDefinition(ADMIN);
		const player = await makePlayer();
		const first = await ensureGrant({
			key: "role.admin",
			source: "test",
			userId: player.userId,
		});
		expect(first.status).toBe("granted");
		const second = await ensureGrant({
			key: "role.admin",
			source: "test",
			userId: player.id,
		});
		expect(second.status).toBe("held");

		const copies = await InventoryItemModel.find({
			itemId: def._id,
			userId: player.userId,
		}).lean();
		expect(copies).toHaveLength(1);
		expect(copies[0]?.steamId).toBe(player.steamId);
		const grants = await TitleGrantModel.find({ userId: player.userId }).lean();
		expect(grants).toHaveLength(1);
		expect(grants[0]?.serial).toBe(copies[0]?.serial ?? -1);
		expect(first).toEqual({
			serial: grants[0]?.serial ?? null,
			status: "granted",
		});
		expect(second).toEqual({
			serial: grants[0]?.serial ?? null,
			status: "held",
		});

		const notes = await NotificationModel.find({
			recipientId: player.userId,
		}).lean();
		expect(notes).toHaveLength(1);
		expect(notes[0]).toMatchObject({
			category: "activity",
			title: "New title",
			type: "title.granted",
		});
		expect(notes[0]?.message).toContain("Admin");

		const created = await ItemHistoryModel.find({
			event: "created",
			itemId: def._id,
		}).lean();
		expect(created).toHaveLength(1);
		expect(created[0]?.refType).toBe("TitleGrant");
		expect(await ItemDropModel.countDocuments({ itemId: def._id })).toBe(0);
		expect(await activeTitleKeys(player.userId)).toEqual(["role.admin"]);
	});

	test("silent grants send no notice", async () => {
		await ensureTitleDefinition(ADMIN);
		const player = await makePlayer();
		const result = await ensureGrant({
			key: "role.admin",
			silent: true,
			source: "test",
			userId: player.userId,
		});
		expect(result.status).toBe("granted");
		expect(
			await NotificationModel.countDocuments({ recipientId: player.userId })
		).toBe(0);
	});

	test("never equips: a new title waits in the inventory (#945)", async () => {
		const admin = await ensureTitleDefinition(ADMIN);
		await ensureTitleDefinition(MOD);
		const fresh = await makePlayer();
		await ensureGrant({ key: ADMIN.key, source: "test", userId: fresh.id });
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);
		const copy = await InventoryItemModel.findOne({
			userId: fresh.userId,
		}).lean();
		expect(copy?.loadoutSlot ?? null).toBeNull();

		// A player who wears one title keeps it when given another.
		const wearer = await makePlayer();
		await ensureGrant({ key: ADMIN.key, source: "test", userId: wearer.id });
		await LoadoutSlotModel.create({
			itemId: admin._id,
			preset: 0,
			slot: 77,
			steamId: wearer.steamId,
			userId: wearer.userId,
		});
		await ensureGrant({ key: MOD.key, source: "test", userId: wearer.id });
		const slots = await LoadoutSlotModel.find({
			userId: wearer.userId,
		}).lean();
		expect(slots.map((s) => [s.slot, String(s.itemId)])).toEqual([
			[77, String(admin._id)],
		]);
	});

	test("a key without a store item is missing; a bad key throws", async () => {
		const player = await makePlayer();
		expect(
			await ensureGrant({ key: "donor.3", source: "test", userId: player.id })
		).toEqual({ status: "missing" });
		expect(await findTitleDefinition("donor.3")).toBeNull();
		await expect(
			ensureGrant({ key: "not a key", source: "test", userId: player.id })
		).rejects.toMatchObject({ code: "TITLE_KEY_UNKNOWN" });
		expect(await TitleGrantModel.countDocuments({})).toBe(0);
	});
});

describe("revokeGrant", () => {
	test("ends the copy, unequips it, closes the grant and tells nobody", async () => {
		const def = await ensureTitleDefinition(ADMIN);
		const player = await makePlayer();
		await ensureGrant({ key: "role.admin", source: "test", userId: player.id });
		await LoadoutSlotModel.create({
			itemId: def._id,
			preset: 0,
			slot: 77,
			steamId: player.steamId,
			userId: player.userId,
		});
		const notices = await NotificationModel.countDocuments({});

		expect(await revokeGrant({ key: "role.admin", userId: player.id })).toBe(
			true
		);
		expect(
			await InventoryItemModel.countDocuments({ userId: player.userId })
		).toBe(0);
		expect(
			await LoadoutSlotModel.countDocuments({ userId: player.userId })
		).toBe(0);
		const grant = await TitleGrantModel.findOne({
			userId: player.userId,
		}).lean();
		expect(grant?.removedAt).toBeInstanceOf(Date);
		const revoked = await ItemHistoryModel.find({ event: "revoked" }).lean();
		expect(revoked).toHaveLength(1);
		expect(revoked[0]).toMatchObject({ location: "gone", via: "title" });
		expect(await NotificationModel.countDocuments({})).toBe(notices);
		expect(await activeTitleKeys(player.userId)).toEqual([]);

		expect(await revokeGrant({ key: "role.admin", userId: player.id })).toBe(
			false
		);
	});

	test("a revoked title can be granted again", async () => {
		await ensureTitleDefinition(ADMIN);
		const player = await makePlayer();
		await ensureGrant({ key: "role.admin", source: "test", userId: player.id });
		await revokeGrant({ key: "role.admin", userId: player.id });
		const again = await ensureGrant({
			key: "role.admin",
			source: "test",
			userId: player.id,
		});
		expect(again.status).toBe("granted");
		expect(
			await TitleGrantModel.countDocuments({ userId: player.userId })
		).toBe(2);
		expect(
			await TitleGrantModel.countDocuments({
				removedAt: null,
				userId: player.userId,
			})
		).toBe(1);
		expect(
			await InventoryItemModel.countDocuments({ userId: player.userId })
		).toBe(1);
	});
});
