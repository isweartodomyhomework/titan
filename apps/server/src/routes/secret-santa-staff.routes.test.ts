// HTTP tests for /api/secret-santa/admin: the role matrix of every staff
// route, the schedule and minimum rules, cancelling (every wrapped parcel
// returns), and the numbers the player docs quote.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	SANTA_CARD_MAX,
	SANTA_GIFT_MAX_ITEMS,
	SANTA_OPEN_DAYS,
} from "@hype/contracts/secret-santa";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../testing/db";
// Type-only: erased, so the harness loads after the environment is set.
import type { TestUser } from "./secret-santa/test-harness";

const CANCELLED_LOG_RE = /cancelled Secret Santa 2026/;

const ITEM_MINIMUM_LOG_RE = /item minimum/;

const SCHEDULE_LOG_RE = /Secret Santa 2026 schedule/;

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	InventoryItemModel,
	mongoose,
	SecretSantaEventModel,
	SecretSantaParcelModel,
	ServerLogModel,
} = await import("@hype/db");
const { giveItems, inOrder, makeEventAt, makeUser, moveTo, santa } =
	await import("./secret-santa/test-harness");

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const REASON = { reason: "Checked with the owner" };
const inDays = (days: number) =>
	new Date(Date.now() + days * 86_400_000).toISOString();

/** Three players with a gift in (2 items each), matched; joining is open. */
async function joinedTrio(): Promise<TestUser[]> {
	await makeEventAt("join");
	const players = [await makeUser(), await makeUser(), await makeUser()];
	await inOrder(players, async (p) => {
		const res = await santa("PUT", "/gift", p, {
			body: { card: "", items: await giveItems(p, 2), paper: "kraft" },
		});
		expect(res.status).toBe(200);
	});
	return players;
}

describe("role matrix", () => {
	test("each staff route answers only to its role", async () => {
		await makeEventAt("join");
		const users = {
			admin: await makeUser("admin"),
			mod: await makeUser("mod"),
			root: await makeUser("root"),
			user: await makeUser("user"),
		};
		// [method, path, body, status for user, mod, admin, root]
		const matrix = [
			["GET", "/admin/overview", undefined, 403, 200, 200, 200],
			[
				"PATCH",
				"/admin/schedule",
				// In the joining fixture parcels open in 3 days; half a day later is still in order.
				{ ...REASON, opensAt: inDays(3.5) },
				403,
				403,
				403,
				200,
			],
			[
				"PATCH",
				"/admin/minimum",
				{ ...REASON, minItemValueCents: 700 },
				403,
				403,
				403,
				200,
			],
			["POST", "/admin/cancel", REASON, 403, 403, 403, 200],
		] as const;
		await inOrder(matrix, async ([method, path, body, ...expected]) => {
			expect((await santa(method, path, null, { body })).status).toBe(401);
			const got: number[] = [];
			await inOrder(
				[users.user, users.mod, users.admin, users.root],
				async (user) => {
					got.push((await santa(method, path, user, { body })).status);
				}
			);
			expect({ got, path }).toEqual({ got: [...expected], path });
		});
		// Staff mutations need a reason and an Idempotency-Key.
		const again = await makeUser("root");
		expect(
			(await santa("POST", "/admin/cancel", again, { body: {} })).status
		).toBe(400);
		const noKey = await santa("POST", "/admin/cancel", again, {
			body: REASON,
			key: null,
		});
		expect(noKey.json.error.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
	});
});

describe("schedule and minimum (root)", () => {
	test("a time can change until it has passed, in order, and the change is logged", async () => {
		await makeEventAt("join");
		const root = await makeUser("root");
		const patch = (body: Record<string, unknown>) =>
			santa("PATCH", "/admin/schedule", root, { body: { ...REASON, ...body } });
		const overview = await santa("GET", "/admin/overview", root);
		expect(overview.json.editable).toEqual([
			"signupClosesAt",
			"opensAt",
			"deliverAt",
		]);
		// Joining already opened.
		expect((await patch({ signupOpensAt: inDays(0.5) })).json.error.code).toBe(
			"STAGE_STARTED"
		);
		expect((await patch({ signupClosesAt: inDays(-1) })).json.error.code).toBe(
			"STAGE_IN_PAST"
		);
		expect((await patch({ opensAt: inDays(0.5) })).json.error.code).toBe(
			"SCHEDULE_ORDER"
		);
		expect((await patch({ opensAt: "25 Dec" })).status).toBe(400);
		const to = inDays(2);
		expect((await patch({ signupClosesAt: to })).status).toBe(200);
		const event = await SecretSantaEventModel.findOne({ year: 2026 }).lean();
		expect(event?.signupClosesAt.toISOString()).toBe(to);
		const log = await ServerLogModel.findOne({
			message: SCHEDULE_LOG_RE,
		}).lean();
		expect(log?.message).toContain("Joining closes, last match");
		expect(log?.message).toContain("Checked with the owner");
	});

	test("the minimum can change while joining is open, then it is fixed", async () => {
		await makeEventAt("join");
		const root = await makeUser("root");
		const set = (cents: unknown) =>
			santa("PATCH", "/admin/minimum", root, {
				body: { ...REASON, minItemValueCents: cents },
			});
		expect((await set(900)).status).toBe(200);
		expect((await set(-1)).status).toBe(400);
		expect((await set(12.5)).status).toBe(400);
		expect((await set(10_000_001)).status).toBe(400);
		expect((await set(600)).status).toBe(200);
		expect(
			(await santa("GET", "/state", null)).json.event.minItemValueCents
		).toBe(600);
		await moveTo("waiting");
		expect((await set(100)).json.error.code).toBe("GIFT_CLOSED");
		expect(
			await ServerLogModel.countDocuments({ message: ITEM_MINIMUM_LOG_RE })
		).toBe(2);
	});
});

describe("numbers and cancel", () => {
	test("the overview counts who is waiting, matched and wrapped", async () => {
		// The second gift makes a pair; the third waits for the next one.
		await joinedTrio();
		const mod = await makeUser("mod");
		const overview = await santa("GET", "/admin/overview", mod);
		expect(overview.json.numbers).toEqual({
			matched: 2,
			opened: 0,
			returned: 0,
			waiting: 1,
			wrapped: 3,
		});
		expect(overview.json.event.joinedCount).toBe(3);
	});

	test("cancel returns every wrapped parcel to its giver", async () => {
		const players = await joinedTrio();
		const root = await makeUser("root");
		expect(await InventoryItemModel.countDocuments({})).toBe(0);
		const cancelled = await santa("POST", "/admin/cancel", root, {
			body: { reason: "Catalogue prices were wrong" },
		});
		expect(cancelled.status).toBe(200);
		expect(cancelled.json).toEqual({ returned: 3 });
		expect(
			await SecretSantaParcelModel.countDocuments({ state: "wrapped" })
		).toBe(0);
		await inOrder(players, async (p) => {
			expect(await InventoryItemModel.countDocuments({ userId: p.id })).toBe(2);
			const state = await santa("GET", "/state", p);
			expect(state.json.event.stage).toBe("cancelled");
			expect(state.json.event.cancelReason).toBe("Catalogue prices were wrong");
			expect(state.json.viewer.outgoing.returnedReason).toBe("cancelled");
		});
		const second = await santa("POST", "/admin/cancel", root, { body: REASON });
		expect(second.json.error.code).toBe("EVENT_CANCELLED");
		const log = await ServerLogModel.findOne({
			message: CANCELLED_LOG_RE,
		}).lean();
		expect(log?.message).toContain("Catalogue prices were wrong");
	});
});

describe("player docs", () => {
	test("the numbers on the docs page are the ones in the code", () => {
		const page = readFileSync(
			join(
				import.meta.dir,
				"../../../fumadocs/content/docs/community/secret-santa.mdx"
			),
			"utf8"
		);
		for (const fact of [
			`up to ${SANTA_GIFT_MAX_ITEMS} items`,
			`${SANTA_CARD_MAX} characters`,
			`${SANTA_OPEN_DAYS} days`,
			"1 December",
			"24 December",
			"23:00 UTC",
			"25 December",
			"00:00 UTC",
		]) {
			expect(page).toContain(fact);
		}
	});
});
