// #804 money exactly-once checks: the same Polar order or Idempotency-Key many
// times at once has one effect; many different payments for one TF2 order
// fulfil it once and record the rest as failed; a failure after the money
// moved leaves nothing behind, and the retry then applies once.
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
	CouponModel,
	ExchangeOrderModel,
	InventoryItemModel,
	LedgerEntryModel,
	PaymentOrderModel,
	ShopPurchaseModel,
	StockModel,
} from "@hype/db";

import { createTf2Order } from "./exchange-tf2";
import { handleOrderPaid } from "./polar";
import { buyItem } from "./shop";
import {
	ledgerOf,
	makeItem,
	makeUser,
	polarOrder,
	profileOf,
	race,
	setupTestDb,
} from "./test-helpers";

setupTestDb("money_once");

const IDS = {
	exchange: "prod_ex",
	expPack: "prod_exp",
	giftcard: "prod_gc",
	titanPlus: "prod_plus",
};
const N = 10;
const key = () => crypto.randomUUID();
const injected = () => {
	throw new Error("injected failure");
};

const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
	for (const spy of spies.splice(0)) {
		spy.mockRestore();
	}
});

describe("Polar order.paid", () => {
	test(`${N} deliveries of one order at once → one payment row, one gift card`, async () => {
		const u = await makeUser();
		const order = polarOrder(u, {
			product: { metadata: { credits: 10 }, name: "Gift card" },
			productId: "prod_gc",
		});
		await race(N, () => handleOrderPaid(order, IDS));
		await handleOrderPaid(order, IDS);
		expect(
			await PaymentOrderModel.countDocuments({ polarOrderId: order.id })
		).toBe(1);
		expect(
			(await PaymentOrderModel.findOne({ polarOrderId: order.id }).lean())
				?.status
		).toBe("fulfilled");
		expect(await CouponModel.countDocuments({ purchasedById: u })).toBe(1);
	});

	test("a failure after the grant rolls everything back; the redelivery grants once", async () => {
		const u = await makeUser();
		const order = polarOrder(u, {
			product: { metadata: { credits: 10 }, name: "Gift card" },
			productId: "prod_gc",
		});
		spies.push(
			spyOn(PaymentOrderModel, "updateOne").mockImplementationOnce(
				injected as never
			)
		);
		await expect(handleOrderPaid(order, IDS)).rejects.toThrow(
			"injected failure"
		);
		expect(
			await PaymentOrderModel.countDocuments({ polarOrderId: order.id })
		).toBe(0);
		expect(await CouponModel.countDocuments({ purchasedById: u })).toBe(0);

		await handleOrderPaid(order, IDS);
		await handleOrderPaid(order, IDS);
		expect(await CouponModel.countDocuments({ purchasedById: u })).toBe(1);
	});
});

describe("TF2 order paid by card", () => {
	test("a second, different payment for a paid order is failed, not fulfilled", async () => {
		await StockModel.deleteMany({});
		await StockModel.create({ priceCents: 250, quantity: 5, type: "key" });
		const u = await makeUser();
		const order = await createTf2Order(u, "key", 1);
		const pay = () =>
			polarOrder(u, {
				metadata: { exchangeOrderId: order.id },
				netAmount: 250,
				productId: "prod_ex",
			});
		const first = pay();
		const second = pay();
		await handleOrderPaid(first, IDS);
		await handleOrderPaid(second, IDS);
		await handleOrderPaid(first, IDS); // redelivery of the one that paid
		expect(
			(await PaymentOrderModel.findOne({ polarOrderId: first.id }).lean())
				?.status
		).toBe("fulfilled");
		expect(
			await PaymentOrderModel.findOne({ polarOrderId: second.id }).lean()
		).toMatchObject({
			fulfilment: { ok: false, reason: "exchange order already pending" },
			status: "failed",
		});
		const row = await ExchangeOrderModel.findById(order.id).lean();
		expect(row?.status).toBe("pending");
		expect(row?.stockReserved).toBe(1);
		expect((await StockModel.findOne({ type: "key" }).lean())?.quantity).toBe(
			4
		);
	});

	test(`${N} different payments at once → exactly one fulfils, stock reserved once`, async () => {
		await StockModel.deleteMany({});
		await StockModel.create({ priceCents: 250, quantity: 5, type: "key" });
		const u = await makeUser();
		const order = await createTf2Order(u, "key", 2);
		const payments = Array.from({ length: N }, () =>
			polarOrder(u, {
				metadata: { exchangeOrderId: order.id },
				netAmount: 500,
				productId: "prod_ex",
			})
		);
		await race(N, (i) => handleOrderPaid(payments[i] as never, IDS));
		// Polar redelivers whatever failed (a write conflict out of retries).
		for (const payment of payments) {
			// biome-ignore lint/performance/noAwaitInLoops: redeliveries one by one, like Polar
			await handleOrderPaid(payment, IDS);
		}
		const rows = await PaymentOrderModel.find({
			polarOrderId: { $in: payments.map((p) => p.id) },
		}).lean();
		expect(rows).toHaveLength(N);
		expect(rows.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect(rows.filter((r) => r.status === "failed")).toHaveLength(N - 1);
		const paid = rows.find((r) => r.status === "fulfilled");
		const row = await ExchangeOrderModel.findById(order.id).lean();
		expect(String(row?.paymentOrderId)).toBe(String(paid?._id));
		expect((await StockModel.findOne({ type: "key" }).lean())?.quantity).toBe(
			3
		);
	});
});

describe("shop purchase", () => {
	test(`same Idempotency-Key ${N} times at once → charged once, one ledger row`, async () => {
		const userId = await makeUser({ credits: 5000 });
		const itemId = await makeItem({ price: 1000 });
		const k = key();
		const { ok } = await race(N, () => buyItem(userId, itemId, k));
		// A caller that lost every retry gets an error and retries with the key.
		const again = await buyItem(userId, itemId, k);
		expect(again.replayed).toBe(true);
		expect(ok.filter((r) => !r.replayed).length).toBeLessThanOrEqual(1);
		expect(new Set([...ok, again].map((r) => String(r.purchaseId))).size).toBe(
			1
		);
		expect((await profileOf(userId))?.credits).toBe(4000);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		expect(await ledgerOf(userId, "shop.purchase")).toHaveLength(1);
	});

	test(`${N} different keys with balance for one → one effect, never negative`, async () => {
		const userId = await makeUser({ credits: 500 });
		const itemId = await makeItem({ price: 500 });
		const { ok } = await race(N, () => buyItem(userId, itemId, key()));
		expect(ok).toHaveLength(1);
		expect((await profileOf(userId))?.credits).toBe(0);
		expect(await ledgerOf(userId, "shop.purchase")).toHaveLength(1);
		expect(await ShopPurchaseModel.countDocuments({ userId })).toBe(1);
	});

	test("a failure after the debit leaves no half state; the retry charges once", async () => {
		const userId = await makeUser({ credits: 5000 });
		const itemId = await makeItem({ price: 1000 });
		const k = key();
		spies.push(
			spyOn(ShopPurchaseModel, "create").mockImplementationOnce(
				injected as never
			)
		);
		await expect(buyItem(userId, itemId, k)).rejects.toThrow(
			"injected failure"
		);
		expect((await profileOf(userId))?.credits).toBe(5000);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(0);
		expect(await LedgerEntryModel.countDocuments({ userId })).toBe(0);

		const res = await buyItem(userId, itemId, k);
		expect(res.replayed).toBe(false);
		expect((await buyItem(userId, itemId, k)).replayed).toBe(true);
		expect((await profileOf(userId))?.credits).toBe(4000);
		expect(await InventoryItemModel.countDocuments({ userId })).toBe(1);
		expect(await ledgerOf(userId, "shop.purchase")).toHaveLength(1);
	});
});
