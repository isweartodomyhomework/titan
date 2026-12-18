// #804 proofs for Secret Santa over HTTP: putting a gift in, taking it back
// and opening a parcel each move the items exactly once, whether the same
// Idempotency-Key arrives twice (also at once) or ten clicks race with
// different keys, and a failure in the middle of opening leaves the parcel
// wrapped with nothing delivered.
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { randomUUID } from "node:crypto";

import {
	type ArmedFailpoint,
	failOnCall,
} from "../services/market/testing/failpoint";
import { clearTestDatabase, SERVER_TEST_DB_URL } from "../testing/db";
// Type-only: erased, so the harness loads after the environment is set.
import type { TestUser } from "./secret-santa/test-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	InventoryItemModel,
	mongoose,
	NotificationModel,
	SecretSantaEntryModel,
	SecretSantaParcelModel,
} = await import("@hype/db");
const {
	closeJoining,
	giveItems,
	makeEventAt,
	makeUser,
	matchedTrio,
	moveTo,
	santa,
} = await import("./secret-santa/test-harness");

const N = 10;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

let armed: ArmedFailpoint | null = null;

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterEach(() => {
	armed?.restore();
	armed = null;
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const inventoryOf = (user: TestUser) =>
	InventoryItemModel.countDocuments({ userId: user.id });

const liveParcels = (user: TestUser) =>
	SecretSantaParcelModel.find({ live: true, santaId: user.id }).lean();

/** Items in the user's inventory plus in their live parcel. */
async function heldBy(user: TestUser): Promise<number> {
	const parcels = await liveParcels(user);
	const wrapped = parcels.reduce((sum, p) => sum + p.items.length, 0);
	return (await inventoryOf(user)) + wrapped;
}

describe("put a gift in: once", () => {
	test("the same key sent 10 times at once wraps one parcel", async () => {
		await makeEventAt("join");
		const player = await makeUser();
		const body = {
			card: "",
			items: await giveItems(player, 2),
			paper: "kraft",
		};
		const key = randomUUID();
		const results = await Promise.all(
			range(N).map(() => santa("PUT", "/gift", player, { body, key }))
		);
		for (const r of results) {
			expect([200, 409]).toContain(r.status);
		}
		const late = await santa("PUT", "/gift", player, { body, key });
		expect(late.status).toBe(200);
		expect(await SecretSantaEntryModel.countDocuments({})).toBe(1);
		const parcels = await liveParcels(player);
		expect(parcels).toHaveLength(1);
		expect(parcels[0]?.items).toHaveLength(2);
		expect(await inventoryOf(player)).toBe(0);
	});

	test("10 different gifts at once: one live parcel, no item lost or copied", async () => {
		await makeEventAt("join");
		const player = await makeUser();
		const items = await giveItems(player, N);
		const results = await Promise.all(
			items.map((id) =>
				santa("PUT", "/gift", player, {
					body: { card: "", items: [id], paper: "kraft" },
				})
			)
		);
		expect(results.some((r) => r.status === 200)).toBe(true);
		for (const r of results) {
			expect([200, 409, 503]).toContain(r.status);
			if (r.status === 503) {
				// Lost the write conflict too often: retryable, nothing changed.
				expect(r.json.error.code).toBe("TRANSACTION_CONFLICT");
			}
		}
		expect(await SecretSantaEntryModel.countDocuments({})).toBe(1);
		const parcels = await liveParcels(player);
		expect(parcels).toHaveLength(1);
		expect(parcels[0]?.items).toHaveLength(1);
		expect(await heldBy(player)).toBe(N);
	});
});

describe("take the gift back: once", () => {
	test("10 takes at once return the items one time", async () => {
		await makeEventAt("join");
		const player = await makeUser();
		const put = await santa("PUT", "/gift", player, {
			body: { card: "", items: await giveItems(player, 2), paper: "kraft" },
		});
		expect(put.status).toBe(200);
		const results = await Promise.all(
			range(N).map(() => santa("DELETE", "/gift", player))
		);
		expect(results.filter((r) => r.status === 200)).toHaveLength(1);
		for (const r of results.filter((x) => x.status !== 200)) {
			expect([404, 409]).toContain(r.status);
		}
		expect(await inventoryOf(player)).toBe(2);
		expect(await liveParcels(player)).toHaveLength(0);
	});
});

describe("open the parcel: once", () => {
	async function openDay() {
		const trio = await matchedTrio();
		await closeJoining();
		await moveTo("open");
		return trio;
	}

	test("the same key at once and 10 different keys deliver the items one time", async () => {
		const { giver, recipient } = await openDay();
		const key = randomUUID();
		const same = await Promise.all(
			range(3).map(() => santa("POST", "/parcel/open", recipient, { key }))
		);
		expect(same.some((r) => r.status === 200)).toBe(true);
		const fresh = await Promise.all(
			range(N).map(() => santa("POST", "/parcel/open", recipient))
		);
		for (const r of fresh) {
			expect(r.status).toBe(200);
		}
		expect(await inventoryOf(recipient)).toBe(2);
		const parcel = await SecretSantaParcelModel.findOne({
			santaId: giver.id,
		}).lean();
		expect(parcel?.state).toBe("opened");
		expect(
			await NotificationModel.countDocuments({
				recipientId: recipient.id,
				type: "santa.opened",
			})
		).toBe(1);
	});

	test("a failure after the items are put in leaves the parcel wrapped; the retry opens it", async () => {
		const { giver, recipient } = await openDay();
		const key = randomUUID();
		// The notices are written after the rows reach the inventory.
		armed = failOnCall(NotificationModel, "insertMany", 1);
		const failed = await santa("POST", "/parcel/open", recipient, { key });
		expect(failed.status).toBe(500);
		armed.restore();
		armed = null;
		expect(await inventoryOf(recipient)).toBe(0);
		const wrapped = await SecretSantaParcelModel.findOne({
			santaId: giver.id,
		}).lean();
		expect(wrapped?.state).toBe("wrapped");
		expect(wrapped?.items).toHaveLength(2);
		const retry = await santa("POST", "/parcel/open", recipient, { key });
		expect(retry.status).toBe(200);
		expect(await inventoryOf(recipient)).toBe(2);
	});
});
