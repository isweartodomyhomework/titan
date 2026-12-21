// HTTP-level checks of the casino spend routes (safe attempts, lottery tickets
// and contributions, giveaway create/join): Idempotency-Key required, exact
// replays return the stored result without spending again, and concurrent
// requests with distinct keys cannot overspend. Also the stake picker
// (GET /stake-items) that offers the caller's inventory items.
import { beforeEach, describe, expect, test } from "bun:test";

import { IDEMPOTENT_REPLAY_HEADER } from "@hype/contracts/idempotency";
import {
	GIVEAWAY_RULES,
	GiveawayEntryModel,
	GiveawayModel,
	InventoryItemModel,
	LOTTERY_RULES,
	LotteryModel,
	LotteryTicketModel,
	mongoose,
	SafeAttemptModel,
	SafeModel,
	StoreItemModel,
} from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	inventoryOf,
	makeStakeItems,
	makeUser,
	profileOf,
	setupTestDb,
	testDbUrl,
} from "../services/casino/test-helpers";

process.env.DATABASE_URL = testDbUrl("routes_casino");
process.env.JOBS_ENABLED = "false";
const { casinoRoutes } = await import("./casino");
const { ensureActiveSafe } = await import("../services/casino/safe");
const { ensureOpenLottery } = await import("../services/casino/lottery");
const { get, post } = await buildTestClient("/api/casino", (app) => {
	app.route("/api/casino", casinoRoutes);
});

setupTestDb("routes_casino");
beforeEach(clearCollections);

interface ErrorBody {
	code: string;
	message: string;
}

const wrongCode = async () => {
	const safe = await SafeModel.findById((await ensureActiveSafe())._id)
		.select("+code")
		.lean();
	return ((safe?.code ?? 0) + 1) % 10_000;
};

describe("GET /stake-items", () => {
	test("lists the caller's inventory items; a staked item leaves the list", async () => {
		const u = await makeUser();
		const [a, b] = (await makeStakeItems(u, [300, 400])) as [string, string];
		expect((await get("/stake-items")).status).toBe(401);
		const list = async () =>
			(
				(await (await get("/stake-items", u.id)).json()) as {
					items: { id: string }[];
				}
			).items.map((i) => i.id);
		expect((await list()).sort()).toEqual([a, b].sort());
		const lottery = await ensureOpenLottery();
		const res = await post(`/lottery/${lottery._id}/contribute`, u.id, {
			itemIds: [a],
		});
		expect(res.status).toBe(200);
		expect(await list()).toEqual([b]);
	});

	interface StakePage {
		items: { id: string; name: string }[];
		nextCursor: string | null;
		total?: number;
	}
	interface StakeGroups {
		groups: { ids: string[]; item: { id: string; name: string } }[];
		total: number;
	}
	/** Every page after `cursor`, one after the other. */
	const pagesFrom = async (
		userId: string,
		query: string,
		cursor?: string
	): Promise<StakePage[]> => {
		const at = cursor ? `&cursor=${cursor}` : "";
		const res = await get(`/stake-items?limit=100${query}${at}`, userId);
		expect(res.status).toBe(200);
		const page = (await res.json()) as StakePage;
		return page.nextCursor
			? [page, ...(await pagesFrom(userId, query, page.nextCursor))]
			: [page];
	};

	test("a player with 2,450 items reaches every one: in pages, by search and all at once", async () => {
		const u = await makeUser();
		const other = await makeUser();
		await makeStakeItems(other, [100]);
		const singles = await makeStakeItems(
			u,
			Array.from({ length: 2200 }, () => 50)
		);
		// A pile of one item, so pages end in the middle of its copies.
		const [first] = await makeStakeItems(u, [900]);
		const pile = await InventoryItemModel.findById(first).lean();
		const copies = await InventoryItemModel.insertMany(
			Array.from({ length: 249 }, () => ({
				itemId: pile?.itemId,
				steamId: u.steamId,
				userId: u.userId,
			}))
		);
		await StoreItemModel.updateOne(
			{ _id: pile?.itemId },
			{ $set: { name: "#FFCC00Golden Pan", quality: "Unusual" } }
		);
		const pan = [String(first), ...copies.map((c) => String(c._id))];
		// A favourite is protected: never offered.
		const [kept] = await makeStakeItems(u, [100]);
		await InventoryItemModel.updateOne(
			{ _id: kept },
			{ $set: { favourite: true } }
		);

		const pages = await pagesFrom(u.id, "");
		expect(pages).toHaveLength(25);
		expect(pages[0]?.total).toBe(2450);
		expect(pages[1]?.total).toBeUndefined();
		const ids = pages.flatMap((p) => p.items.map((i) => i.id));
		expect(ids).toHaveLength(2450);
		expect([...ids].sort()).toEqual([...singles, ...pan].sort());
		expect(pages[0]?.items[0]?.name).toBe("Golden Pan");

		const found = await pagesFrom(u.id, "&search=unusual%20golden");
		expect(found).toHaveLength(3);
		expect(found[0]?.total).toBe(250);
		expect(new Set(found.flatMap((p) => p.items.map((i) => i.id)))).toEqual(
			new Set(pan)
		);
		// The oldest row, which a list of the newest 2,000 never showed.
		const [oldest] = await pagesFrom(u.id, "&search=item%200");
		expect(oldest?.items.map((i) => i.id)).toEqual([singles[0] as string]);

		const all = (await (
			await get("/stake-items/all", u.id)
		).json()) as StakeGroups;
		expect(all.total).toBe(2450);
		expect(all.groups).toHaveLength(2201);
		expect(all.groups[0]?.ids).toHaveLength(250);
		expect(all.groups[0]?.ids).toContain(all.groups[0]?.item.id as string);
		expect(all.groups.flatMap((g) => g.ids)).toEqual(ids);
	}, 120_000);

	test("picking all stops at what a giveaway holds: 5,000 of 5,001", async () => {
		const u = await makeUser();
		const [first] = await makeStakeItems(u, [900]);
		const row = await InventoryItemModel.findById(first).lean();
		await InventoryItemModel.insertMany(
			Array.from({ length: GIVEAWAY_RULES.maxItems - 1 }, () => ({
				itemId: row?.itemId,
				steamId: u.steamId,
				userId: u.userId,
			}))
		);
		const all = async () =>
			(await (await get("/stake-items/all", u.id)).json()) as StakeGroups;
		const full = await all();
		expect(full.total).toBe(5000);
		expect(full.groups[0]?.ids).toHaveLength(5000);
		await makeStakeItems(u, [100]);
		const over = await all();
		expect(over.total).toBe(5001);
		expect(over.groups.flatMap((g) => g.ids)).toHaveLength(5000);
	}, 60_000);

	test("needs a session; a broken cursor is an error, not page one again", async () => {
		const u = await makeUser();
		expect((await get("/stake-items/all")).status).toBe(401);
		const res = await get("/stake-items?cursor=nonsense", u.id);
		expect(res.status).toBe(400);
		expect(await errorCode(res)).toBe("INVALID_CURSOR");
		expect(await pagesFrom(u.id, "")).toEqual([
			{ items: [], nextCursor: null, total: 0 },
		]);
	});
});

describe("POST /safe/try", () => {
	test("requires an Idempotency-Key", async () => {
		const u = await makeUser({ luckycoins: 5 });
		const res = await post(
			"/safe/try",
			u.id,
			{ code: await wrongCode() },
			null
		);
		expect(res.status).toBe(400);
		expect(await errorCode(res)).toBe("IDEMPOTENCY_KEY_REQUIRED");
		expect((await profileOf(u.id))?.luckycoins).toBe(5);
	});

	test("exact replay charges once and returns the stored result (not CODE_TRIED)", async () => {
		const u = await makeUser({ luckycoins: 10 });
		const body = { code: await wrongCode() };
		const key = crypto.randomUUID();
		const first = await post("/safe/try", u.id, body, key);
		expect(first.status).toBe(200);
		const replay = await post("/safe/try", u.id, body, key);
		expect(replay.status).toBe(200);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(await first.json());
		expect((await profileOf(u.id))?.luckycoins).toBe(5);
		expect(await SafeAttemptModel.countDocuments({})).toBe(1);
	});

	test("concurrent attempts with distinct keys cannot overspend", async () => {
		const u = await makeUser({ luckycoins: 10 });
		const base = await wrongCode();
		const results = await Promise.all(
			Array.from({ length: 6 }, (_, i) =>
				post("/safe/try", u.id, { code: (base + i) % 10_000 })
			)
		);
		const ok = results.filter((r) => r.status === 200).length;
		// The real code may be among them; either way at most 2 attempts fit.
		expect(ok).toBeLessThanOrEqual(2);
		expect((await profileOf(u.id))?.luckycoins).toBe(10 - ok * 5);
	});
});

describe("POST /safe/try-batch", () => {
	test("one call tries the batch; a replay returns it without spending again", async () => {
		const u = await makeUser({ luckycoins: 50 });
		const key = crypto.randomUUID();
		const first = await post("/safe/try-batch", u.id, { count: 5 }, key);
		expect(first.status).toBe(200);
		const body = (await first.json()) as { codes: number[]; spent: number };
		expect(body.spent).toBe(body.codes.length * 5);
		const replay = await post("/safe/try-batch", u.id, { count: 5 }, key);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(body);
		expect((await profileOf(u.id))?.luckycoins).toBe(50 - body.spent);
		expect(await SafeAttemptModel.countDocuments({})).toBe(body.codes.length);
	});

	test("rejects a batch over the cap before spending", async () => {
		const u = await makeUser({ luckycoins: 5000 });
		const res = await post("/safe/try-batch", u.id, { count: 101 });
		expect(res.status).toBe(400);
		expect((await profileOf(u.id))?.luckycoins).toBe(5000);
	});
});

describe("POST /lottery/:id/tickets and /contribute", () => {
	test("ticket replay returns the stored purchase and charges once", async () => {
		const u = await makeUser({ luckycoins: 10 });
		const lottery = await ensureOpenLottery();
		const key = crypto.randomUUID();
		const path = `/lottery/${lottery._id}/tickets`;
		const first = await post(path, u.id, { amount: 3, start: 1 }, key);
		expect(first.status).toBe(200);
		const replay = await post(path, u.id, { amount: 3, start: 1 }, key);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(await first.json());
		expect((await profileOf(u.id))?.luckycoins).toBe(7);
		expect(await LotteryTicketModel.countDocuments({})).toBe(3);
	});

	test("concurrent purchases with distinct keys are capped by the balance", async () => {
		const u = await makeUser({ luckycoins: 2 });
		const lottery = await ensureOpenLottery();
		const results = await Promise.all(
			Array.from({ length: 5 }, (_, i) =>
				post(`/lottery/${lottery._id}/tickets`, u.id, {
					amount: 1,
					start: 10 + i,
				})
			)
		);
		expect(results.filter((r) => r.status === 200)).toHaveLength(2);
		expect((await profileOf(u.id))?.luckycoins).toBe(0);
	});

	test("contribution replay does not pool twice; parallel contributions of one item → one", async () => {
		const u = await makeUser();
		const [a, b] = await makeStakeItems(u, [300, 400]);
		const lottery = await ensureOpenLottery();
		const path = `/lottery/${lottery._id}/contribute`;
		const key = crypto.randomUUID();
		await post(path, u.id, { itemIds: [a] }, key);
		const replay = await post(path, u.id, { itemIds: [a] }, key);
		expect(replay.status).toBe(200);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		const parallel = await Promise.all([
			post(path, u.id, { itemIds: [b] }),
			post(path, u.id, { itemIds: [b] }),
		]);
		expect(parallel.map((r) => r.status).sort()).toEqual([200, 409]);
		expect((await LotteryModel.findById(lottery._id).lean())?.pot).toBe(700);
		expect(await inventoryOf(u.userId)).toHaveLength(0);
	});

	test("200 items go in at once; 201 → a message that names the limit, nothing is taken", async () => {
		const u = await makeUser();
		const lottery = await ensureOpenLottery();
		const path = `/lottery/${lottery._id}/contribute`;
		expect(LOTTERY_RULES.maxItems).toBe(200);
		const items = await makeStakeItems(
			u,
			Array.from({ length: 201 }, () => 10)
		);
		const over = await post(path, u.id, { itemIds: items });
		expect(over.status).toBe(400);
		const { error } = (await over.json()) as { error: ErrorBody };
		expect(error.code).toBe("TOO_MANY_ITEMS");
		expect(error.message).toContain("at most 200 items");
		expect(error.message).toContain("You picked 201: remove 1");
		expect(await inventoryOf(u.userId)).toHaveLength(201);

		const ok = await post(path, u.id, { itemIds: items.slice(1) });
		expect(ok.status).toBe(200);
		expect(await inventoryOf(u.userId)).toHaveLength(1);
		expect((await LotteryModel.findById(lottery._id).lean())?.pot).toBe(2000);
	}, 60_000);
});

describe("POST /giveaways and /giveaways/:id/join", () => {
	const body = (itemIds: string[]) => ({
		itemIds,
		durationSec: 3600,
		maxEntries: 0,
		message: "",
		title: "Gift",
	});

	test("create replay returns the same giveaway", async () => {
		const host = await makeUser();
		const items = await makeStakeItems(host, [100]);
		const key = crypto.randomUUID();
		const first = await post("/giveaways", host.id, body(items), key);
		expect(first.status).toBe(201);
		const replay = await post("/giveaways", host.id, body(items), key);
		expect(replay.status).toBe(201);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		expect(await replay.json()).toEqual(await first.json());
		expect(await GiveawayModel.countDocuments({})).toBe(1);
	});

	test("1,200 items are hosted; above the cap or none → a message that names it, never Invalid input", async () => {
		const host = await makeUser();
		const items = await makeStakeItems(
			host,
			Array.from({ length: 1200 }, () => 50)
		);
		const ok = await post("/giveaways", host.id, body(items));
		expect(ok.status).toBe(201);
		expect(((await ok.json()) as { pot: number }).pot).toBe(60_000);
		expect(await inventoryOf(host.userId)).toHaveLength(0);

		const tooMany = Array.from({ length: GIVEAWAY_RULES.maxItems + 1 }, () =>
			new mongoose.Types.ObjectId().toHexString()
		);
		const over = await post("/giveaways", host.id, body(tooMany));
		expect(over.status).toBe(400);
		const { error } = (await over.json()) as { error: ErrorBody };
		expect(error.code).toBe("TOO_MANY_ITEMS");
		expect(error.message).toContain("at most 5,000 items");
		expect(error.message).toContain("You picked 5,001");

		const none = await post("/giveaways", host.id, body([]));
		expect(none.status).toBe(400);
		expect(await errorCode(none)).toBe("MIN");
	}, 120_000);

	test("join replay returns the stored entry (not ENTERED); parallel joins → one entry", async () => {
		const host = await makeUser();
		const created = (await (
			await post("/giveaways", host.id, body(await makeStakeItems(host, [100])))
		).json()) as { id: string };
		const u = await makeUser();
		const key = crypto.randomUUID();
		const first = await post(`/giveaways/${created.id}/join`, u.id, {}, key);
		expect(first.status).toBe(200);
		const replay = await post(`/giveaways/${created.id}/join`, u.id, {}, key);
		expect(replay.status).toBe(200);
		expect(replay.headers.get(IDEMPOTENT_REPLAY_HEADER)).toBe("true");
		const v = await makeUser();
		const parallel = await Promise.all(
			Array.from({ length: 4 }, () =>
				post(`/giveaways/${created.id}/join`, v.id)
			)
		);
		expect(parallel.filter((r) => r.status === 200)).toHaveLength(1);
		expect(await GiveawayEntryModel.countDocuments({})).toBe(2);
	});
});
