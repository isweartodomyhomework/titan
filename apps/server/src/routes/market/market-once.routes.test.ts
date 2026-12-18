// #804 proofs for the Marketplace money and item paths over HTTP: the same
// Idempotency-Key twice (also at once) runs once, ten requests with
// different keys on a one-time thing (the last unit, a balance just enough
// for one) succeed exactly as allowed, and a failure in the middle (after
// the debit) leaves balances, items and statuses as they were.
import { afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
	InventoryItemModel,
	LedgerEntryModel,
	MarketBuyOrderModel,
	MarketListingModel,
	MarketSaleModel,
	TradeOfferModel,
} from "@hype/db";

import { giveItem } from "../../services/market/market.fixtures";
import {
	type ArmedFailpoint,
	failOnCall,
} from "../../services/market/testing/failpoint";
import type { SessionUser } from "../../testing/session-users";
import { errorCode } from "../../testing/test-client";
import {
	credits,
	loadMarketRoutesSuite,
	makeRouteItem,
	ownerOf,
} from "./market-routes.fixtures";

const { call, makeListing, makeOffer, makeUser } =
	await loadMarketRoutesSuite();

const N = 10;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

let armed: ArmedFailpoint | null = null;
afterEach(() => {
	armed?.restore();
	armed = null;
});

const ledgerRows = (u: SessionUser, reason: string) =>
	LedgerEntryModel.countDocuments({ reason, userId: u.id });

const itemsOf = (u: SessionUser) =>
	InventoryItemModel.countDocuments({ userId: u.id });

describe("listing buy: once", () => {
	test("same key sent 10 times at once: one purchase, one ledger row", async () => {
		const seller = await makeUser();
		const buyer = await makeUser({ credits: 5000 });
		const { id } = await makeListing(seller, 400);
		const key = randomUUID();
		const results = await Promise.all(
			range(N).map(() =>
				call("POST", `/listings/${id}/buy`, { key, user: buyer })
			)
		);
		for (const r of results) {
			expect([200, 409]).toContain(r.status);
		}
		// A late duplicate replays the stored answer.
		const late = await call("POST", `/listings/${id}/buy`, {
			key,
			user: buyer,
		});
		expect(late.status).toBe(200);
		expect(late.headers.get("idempotent-replayed")).toBe("true");
		expect(await credits(buyer)).toBe(5000 - 400);
		expect(await ledgerRows(buyer, "market.listing.buy")).toBe(1);
		expect(await itemsOf(buyer)).toBe(1);
		expect(await MarketSaleModel.countDocuments({ listingId: id })).toBe(1);
	});

	test("balance just enough for one: 10 buys of 10 listings, one succeeds, never negative", async () => {
		const buyer = await makeUser({ credits: 300 });
		const listings = await Promise.all(
			range(N).map(async () => (await makeListing(await makeUser(), 300)).id)
		);
		const results = await Promise.all(
			listings.map((id) => call("POST", `/listings/${id}/buy`, { user: buyer }))
		);
		const ok = results.filter((r) => r.status === 200);
		expect(ok).toHaveLength(1);
		for (const r of results.filter((x) => x.status !== 200)) {
			// biome-ignore lint/performance/noAwaitInLoops: reading a few bodies
			expect(await errorCode(r)).toBe("INSUFFICIENT_FUNDS");
		}
		expect(await credits(buyer)).toBe(0);
		expect(await ledgerRows(buyer, "market.listing.buy")).toBe(1);
		expect(await itemsOf(buyer)).toBe(1);
		expect(
			await MarketListingModel.countDocuments({
				_id: { $in: listings },
				status: "active",
			})
		).toBe(N - 1);
	});

	test("a failure after the debit leaves no half state; the same key then retries", async () => {
		const seller = await makeUser();
		const buyer = await makeUser({ credits: 1000 });
		const { id } = await makeListing(seller, 600);
		const key = randomUUID();
		// Second wallet ledger insert: the buyer was debited, the seller not yet.
		armed = failOnCall(LedgerEntryModel, "insertMany", 2);
		const failed = await call("POST", `/listings/${id}/buy`, {
			key,
			user: buyer,
		});
		expect(failed.status).toBe(500);
		armed.restore();
		armed = null;
		expect(await credits(buyer)).toBe(1000);
		expect(await credits(seller)).toBe(0);
		expect(await ledgerRows(buyer, "market.listing.buy")).toBe(0);
		expect(await itemsOf(buyer)).toBe(0);
		expect((await MarketListingModel.findById(id).lean())?.status).toBe(
			"active"
		);
		expect(await MarketSaleModel.countDocuments({ listingId: id })).toBe(0);
		// The failure released the key: the retry buys, once.
		const retry = await call("POST", `/listings/${id}/buy`, {
			key,
			user: buyer,
		});
		expect(retry.status).toBe(200);
		expect(await credits(buyer)).toBe(400);
		expect(await ledgerRows(buyer, "market.listing.buy")).toBe(1);
	});
});

describe("trade offer accept: once", () => {
	test("same key at once, then 10 different keys: the swap runs once", async () => {
		const alice = await makeUser({ credits: 1000 });
		const bob = await makeUser();
		const { id } = await makeOffer(alice, bob);
		const key = randomUUID();
		const same = await Promise.all(
			range(3).map(() =>
				call("POST", `/trades/${id}/accept`, { key, user: bob })
			)
		);
		expect(same.some((r) => r.status === 200)).toBe(true);
		// Two tabs / a reload: fresh keys answer with the same transition.
		const fresh = await Promise.all(
			range(N).map(() => call("POST", `/trades/${id}/accept`, { user: bob }))
		);
		for (const r of fresh) {
			expect(r.status).toBe(200);
		}
		const aliceAfter = await credits(alice);
		expect(aliceAfter).toBeLessThan(1000);
		expect(await credits(bob)).toBe(1000 - aliceAfter);
		expect(await ledgerRows(alice, "trade.give")).toBe(1);
		expect(await ledgerRows(bob, "trade.receive")).toBe(1);
		expect((await TradeOfferModel.findById(id).lean())?.status).toBe(
			"accepted"
		);
	});

	test("10 accepts with different keys racing: one swap", async () => {
		const alice = await makeUser({ credits: 1000 });
		const bob = await makeUser();
		const { id } = await makeOffer(alice, bob);
		const results = await Promise.all(
			range(N).map(() => call("POST", `/trades/${id}/accept`, { user: bob }))
		);
		expect(results.filter((r) => r.status === 200).length).toBeGreaterThan(0);
		for (const r of results) {
			expect([200, 404]).toContain(r.status);
		}
		expect(await ledgerRows(alice, "trade.give")).toBe(1);
		expect(await ledgerRows(bob, "trade.receive")).toBe(1);
		expect((await credits(alice)) + (await credits(bob))).toBe(1000);
	});

	test("a failure after the sender's debit leaves the offer pending and balances unchanged", async () => {
		const alice = await makeUser({ credits: 1000 });
		const bob = await makeUser();
		const item = await makeRouteItem();
		await giveItem(ownerOf(alice), item._id);
		const { id } = await makeOffer(alice, bob);
		armed = failOnCall(LedgerEntryModel, "insertMany", 2);
		const failed = await call("POST", `/trades/${id}/accept`, { user: bob });
		expect(failed.status).toBe(500);
		armed.restore();
		armed = null;
		expect(await credits(alice)).toBe(1000);
		expect(await credits(bob)).toBe(0);
		expect(await ledgerRows(alice, "trade.give")).toBe(0);
		expect((await TradeOfferModel.findById(id).lean())?.status).toBe("pending");
		const retry = await call("POST", `/trades/${id}/accept`, { user: bob });
		expect(retry.status).toBe(200);
		expect(await ledgerRows(alice, "trade.give")).toBe(1);
	});
});

describe("buy order fill: once", () => {
	test("10 sellers race for the last unit: one sale, escrow paid once", async () => {
		const buyer = await makeUser({ credits: 1000 });
		const item = await makeRouteItem();
		const placed = await call("POST", "/orders", {
			body: { itemId: String(item._id), price: 4, quantity: 1 },
			user: buyer,
		});
		expect(placed.status).toBe(201);
		const orderId = ((await placed.json()) as { id: string }).id;
		expect(await credits(buyer)).toBe(600);
		const sellers = await Promise.all(range(N).map(() => makeUser()));
		const copies = await Promise.all(
			sellers.map((s) => giveItem(ownerOf(s), item._id))
		);
		const results = await Promise.all(
			sellers.map((s, i) =>
				call("POST", "/orders/sell", {
					body: { inventoryItemId: String(copies[i]?._id), minPrice: 400 },
					user: s,
				})
			)
		);
		expect(results.filter((r) => r.status === 200)).toHaveLength(1);
		for (const r of results.filter((x) => x.status !== 200)) {
			expect(r.status).toBe(409);
		}
		expect(await itemsOf(buyer)).toBe(1);
		expect(await credits(buyer)).toBe(600);
		expect(await MarketSaleModel.countDocuments({ buyOrderId: orderId })).toBe(
			1
		);
		expect(
			await LedgerEntryModel.countDocuments({
				reason: "market.buyorder.fill",
				refId: orderId,
			})
		).toBe(1);
		const order = await MarketBuyOrderModel.findById(orderId).lean();
		expect(order).toMatchObject({ filled: 1, remaining: 0, status: "filled" });
		// Nine sellers keep their copy.
		const left = await Promise.all(sellers.map((s) => itemsOf(s)));
		expect(left.reduce((a, b) => a + b, 0)).toBe(N - 1);
	});

	test("balance just enough for one: 10 orders placed at once, one holds the credits", async () => {
		const buyer = await makeUser({ credits: 500 });
		const items = await Promise.all(range(N).map(() => makeRouteItem()));
		const results = await Promise.all(
			items.map((it) =>
				call("POST", "/orders", {
					body: { itemId: String(it._id), price: 5, quantity: 1 },
					user: buyer,
				})
			)
		);
		expect(results.filter((r) => r.status === 201)).toHaveLength(1);
		expect(await credits(buyer)).toBe(0);
		expect(await MarketBuyOrderModel.countDocuments({ userId: buyer.id })).toBe(
			1
		);
	});
});
