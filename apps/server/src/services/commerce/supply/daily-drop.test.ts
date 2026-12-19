// Supply Store daily rotation against the database: one rotation a day (also
// with every replica at once), no repeats within 7 days, staff pins and
// skips, the offers' terms (delivery days, gem prices of the rarest drops),
// and the daily per-player limit of always-in-stock offers (resets at 00:00
// UTC, a refund gives back only a slot of its day).
import { describe, expect, test } from "bun:test";

import {
	SUPPLY_DROP_DEFAULTS,
	type SupplyDropSettings,
} from "@hype/contracts/supply-drop";
import { SUPPLY_MIN_DELIVERY_HOURS } from "@hype/contracts/supply-limits";
import {
	ServerLogModel,
	SupplyDailyDropModel,
	SupplyDropPoolEntryModel,
	SupplyOfferModel,
} from "@hype/db";
import mongoose from "mongoose";

import {
	makeItem,
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../test-helpers";
import { ensureDailyDrop } from "./daily-drop";
import {
	getDropAdmin,
	putDropPlan,
	updateDropSettings,
} from "./daily-drop-admin";
import { gemPrice } from "./delivery-times";
import { supplyPage } from "./offers";
import { buySupplyOffer, cancelSupplyOrder } from "./orders";
import { codeOf, isConflict, key, makeOffer } from "./supply-fixtures";

setupTestDb("supply-daily-drop");

const staff = {
	id: String(new mongoose.Types.ObjectId()),
	name: "Staff",
	steamId: "76561198000000001",
};
const at = (iso: string) => new Date(iso);
/** A repeatable RandomInt (Park-Miller). */
const seeded = (seed: number) => {
	let state = seed + 1;
	return (n: number) => {
		state = (state * 48_271) % 2_147_483_647;
		return Math.floor((state / 2_147_483_647) * n);
	};
};

const rotationOf = (day: string) =>
	SupplyDailyDropModel.findOne({ day }).lean();
const offersOf = (day: string) =>
	SupplyOfferModel.find({
		rotation: { $ne: null },
		startsAt: at(`${day}T00:00:00.000Z`),
	})
		.sort({ sort: 1 })
		.lean();

/** 20 shop items (10.00 to 29.00 credits) and 10 Rare items the shop does not sell. */
async function stock() {
	const shop = await Promise.all(
		Array.from({ length: 20 }, (_, i) =>
			makeItem({ name: `Shop hat ${i}`, price: 1000 + i * 100 })
		)
	);
	const pool = await Promise.all(
		Array.from({ length: 10 }, (_, i) =>
			makeItem({
				image: "https://example.com/drop.png",
				name: `Drop cry ${i}`,
				price: 0,
				quality: "Rare",
				type: "Death Cry",
			})
		)
	);
	await SupplyDropPoolEntryModel.insertMany(pool.map((itemId) => ({ itemId })));
	return { pool, shop };
}

let made: ReturnType<typeof stock> | undefined;
/** The items of every test, made once (after the database is up). */
const fixtures = () => {
	made ??= stock();
	return made;
};

describe("ensureDailyDrop", () => {
	test("puts the day's drop and deals on sale, once", async () => {
		const { pool, shop } = await fixtures();
		const now = at("2027-05-10T00:00:30.000Z");
		const first = await ensureDailyDrop({ now, random: seeded(1) });
		expect(first.created).toBe(true);
		expect(first.day).toBe("2027-05-10");
		expect(first.drops).toBeGreaterThanOrEqual(SUPPLY_DROP_DEFAULTS.minCount);
		expect(first.drops).toBeLessThanOrEqual(SUPPLY_DROP_DEFAULTS.maxCount);
		expect(first.deals).toBeGreaterThanOrEqual(4);
		expect(first.deals).toBeLessThanOrEqual(6);

		const again = await ensureDailyDrop({
			now: at("2027-05-10T13:00:00.000Z"),
		});
		expect(again.created).toBe(false);
		const offers = await offersOf("2027-05-10");
		expect(offers).toHaveLength(first.drops + first.deals);

		const { rarities, deals } = SUPPLY_DROP_DEFAULTS;
		// The priciest 30% of the 20 shop items: 24.00 to 29.00 credits.
		const tier = new Set(shop.slice(14));
		for (const offer of offers) {
			expect(offer.endsAt?.toISOString()).toBe("2027-05-11T00:00:00.000Z");
			expect(offer.deliveryHours).toBeGreaterThanOrEqual(
				SUPPLY_MIN_DELIVERY_HOURS
			);
			expect(offer.limitPeriod).toBe("offer");
			// Rare picks sell for credits.
			expect(offer.currency).toBe("credits");
			expect(offer.stockRemaining).toBe(offer.stockTotal as number);
			const itemId = String(offer.items[0]?.itemId);
			if (offer.rotation === "drop") {
				expect(pool).toContain(itemId);
				expect(offer.exclusive).toBe(true);
				expect(offer.perPlayerLimit).toBe(1);
				expect(offer.stockTotal).toBe(rarities.Rare.stock);
				// A Rare drop takes 3 days.
				expect(offer.deliveryHours).toBe(rarities.Rare.deliveryDays * 24);
				// No Marketplace sales: the rarity's floor price.
				expect(offer.price).toBe(rarities.Rare.floorPrice);
				expect(offer.compareAtPrice).toBeNull();
			} else {
				expect(tier.has(itemId)).toBe(true);
				expect(offer.exclusive).toBe(false);
				expect(offer.perPlayerLimit).toBe(deals.perPlayerLimit);
				// A deal below Legendary takes 1 day.
				expect(offer.deliveryHours).toBe(deals.deliveryDays * 24);
				const off = 100 - (offer.price * 100) / (offer.compareAtPrice ?? 0);
				expect(off).toBeGreaterThanOrEqual(deals.minDiscount - 0.5);
				expect(off).toBeLessThanOrEqual(deals.maxDiscount + 0.5);
				expect(offer.stockTotal).toBeGreaterThanOrEqual(deals.minStock);
				expect(offer.stockTotal).toBeLessThanOrEqual(deals.maxStock);
			}
		}
		const row = await rotationOf("2027-05-10");
		expect(row?.picks.map((p) => String(p.offerId)).sort()).toEqual(
			offers.map((o) => String(o._id)).sort()
		);
	});

	test("the public page says when the next rotation is and shows the struck price", async () => {
		const now = at("2027-05-10T08:00:00.000Z");
		const page = await supplyPage(null, now);
		expect(page.rotation).toEqual({
			deals: true,
			drop: true,
			nextAt: "2027-05-11T00:00:00.000Z",
		});
		const deal = page.offers.find((o) => o.rotation === "deal");
		expect(deal?.compareAtPrice).toBeGreaterThan(deal?.price ?? 0);
	});

	test("a deal is limited to 2 per player, a drop to 1", async () => {
		const now = at("2027-05-10T09:00:00.000Z");
		const u = await makeUser({ credits: 1_000_000 });
		const offers = await offersOf("2027-05-10");
		const deal = offers.find((o) => o.rotation === "deal");
		const drop = offers.find((o) => o.rotation === "drop");
		const buy = (offer: typeof deal) =>
			buySupplyOffer(
				u,
				String(offer?._id),
				{ currency: "credits", price: offer?.price ?? 0 },
				key(),
				now
			);
		await buy(deal);
		await buy(deal);
		await expect(buy(deal)).rejects.toMatchObject({ code: "LIMIT_REACHED" });
		await buy(drop);
		await expect(buy(drop)).rejects.toMatchObject({ code: "LIMIT_REACHED" });
	});

	test("the next day repeats nothing of the last 7 days", async () => {
		const day1 = await rotationOf("2027-05-10");
		const result = await ensureDailyDrop({
			now: at("2027-05-11T00:01:00.000Z"),
			random: seeded(2),
		});
		expect(result.created).toBe(true);
		const day2 = await rotationOf("2027-05-11");
		const before = new Set(day1?.picks.map((p) => String(p.itemId)));
		for (const pick of day2?.picks ?? []) {
			expect(before.has(String(pick.itemId))).toBe(false);
		}
	});

	test("every replica at once: one rotation", async () => {
		const now = at("2027-06-01T00:00:05.000Z");
		const { ok, failed } = await race(6, () => ensureDailyDrop({ now }));
		expect(failed.every(isConflict)).toBe(true);
		expect(ok.filter((r) => r.created)).toHaveLength(1);
		expect(
			await SupplyDailyDropModel.countDocuments({ day: "2027-06-01" })
		).toBe(1);
		const row = await rotationOf("2027-06-01");
		expect(await offersOf("2027-06-01")).toHaveLength(row?.picks.length ?? -1);
	});

	test("staff pins come first and skips are left out", async () => {
		const { pool, shop } = await fixtures();
		const cheap = shop[0] as string;
		const skipped = shop.slice(14);
		await putDropPlan(
			staff,
			"2027-07-01",
			{ pins: [pool[9] as string, cheap], skips: skipped.slice(0, 5) },
			at("2027-06-30T12:00:00.000Z")
		);
		await ensureDailyDrop({
			now: at("2027-07-01T00:00:10.000Z"),
			random: seeded(3),
		});
		const offers = await offersOf("2027-07-01");
		const drops = offers.filter((o) => o.rotation === "drop");
		const deals = offers.filter((o) => o.rotation === "deal");
		expect(String(drops[0]?.items[0]?.itemId)).toBe(pool[9] as string);
		// A pin below the tier is still a deal, with the most units.
		expect(String(deals[0]?.items[0]?.itemId)).toBe(cheap);
		expect(deals[0]?.stockTotal).toBe(SUPPLY_DROP_DEFAULTS.deals.maxStock);
		const ids = offers.map((o) => String(o.items[0]?.itemId));
		for (const id of skipped.slice(0, 5)) {
			expect(ids).not.toContain(id);
		}
		// Today's plan is closed once its rotation is on sale.
		await expect(
			putDropPlan(
				staff,
				"2027-07-01",
				{ pins: [], skips: [] },
				at("2027-07-01T08:00:00.000Z")
			)
		).rejects.toMatchObject({ code: "ROTATION_DONE" });
	});

	test("an item on sale in the shop or standing in for money is never a deal", async () => {
		const onSale = await makeItem({ name: "Sale hat", price: 9000, sale: 0.2 });
		const gift = await makeItem({
			function: "Gift_Card",
			name: "Gift card",
			price: 9500,
		});
		await ensureDailyDrop({
			now: at("2027-08-01T00:00:10.000Z"),
			random: seeded(4),
		});
		const ids = (await offersOf("2027-08-01")).map((o) =>
			String(o.items[0]?.itemId)
		);
		expect(ids.length).toBeGreaterThan(0);
		expect(ids).not.toContain(onSale);
		expect(ids).not.toContain(gift);
	});

	test("both shelves off: no rotation, and the change is logged", async () => {
		const off: SupplyDropSettings = {
			...SUPPLY_DROP_DEFAULTS,
			deals: { ...SUPPLY_DROP_DEFAULTS.deals, enabled: false },
			enabled: false,
		};
		const now = at("2027-09-01T10:00:00.000Z");
		const view = await updateDropSettings(staff, off, now);
		expect(view.settings.enabled).toBe(false);
		const result = await ensureDailyDrop({ now });
		expect(result.created).toBe(false);
		expect(await rotationOf("2027-09-01")).toBeNull();
		expect((await supplyPage(null, now)).rotation).toBeNull();
		const log = await ServerLogModel.findOne({
			message: { $regex: "daily rotation" },
		}).lean();
		expect(log?.message).toContain("deals.enabled true → false");
	});
});

describe("daily limit (limitPeriod: day)", () => {
	const startsAt = at("2027-01-01T00:00:00.000Z");
	const credits = { currency: "credits" as const, price: 500 };

	test("the limit counts today's orders and starts again at 00:00 UTC", async () => {
		const u = await makeUser({ credits: 10_000 });
		const offerId = await makeOffer({
			limitPeriod: "day",
			perPlayerLimit: 2,
			startsAt,
		});
		const day1 = at("2027-03-01T10:00:00.000Z");
		await buySupplyOffer(u, offerId, credits, key(), day1);
		await buySupplyOffer(u, offerId, credits, key(), day1);
		await expect(
			buySupplyOffer(u, offerId, credits, key(), day1)
		).rejects.toMatchObject({
			code: "LIMIT_REACHED",
			details: { limit: 2, period: "day" },
		});
		expect(
			(await supplyPage(u, day1)).offers.find((o) => o.id === offerId)?.bought
		).toBe(2);
		const day2 = at("2027-03-02T00:00:01.000Z");
		expect(
			(await supplyPage(u, day2)).offers.find((o) => o.id === offerId)?.bought
		).toBe(0);
		await buySupplyOffer(u, offerId, credits, key(), day2);
		await buySupplyOffer(u, offerId, credits, key(), day2);
		await expect(
			buySupplyOffer(u, offerId, credits, key(), day2)
		).rejects.toMatchObject({ code: "LIMIT_REACHED" });
		expect((await profileOf(u))?.credits).toBe(8000);
	});

	test("a refund gives back a slot of the day the order was placed only", async () => {
		const u = await makeUser({ credits: 10_000 });
		const offerId = await makeOffer({
			limitPeriod: "day",
			perPlayerLimit: 1,
			startsAt,
		});
		const day1 = at("2027-04-01T10:00:00.000Z");
		const day2 = at("2027-04-02T10:00:00.000Z");
		const a = await buySupplyOffer(u, offerId, credits, key(), day1);
		const b = await buySupplyOffer(u, offerId, credits, key(), day2);
		// Yesterday's order does not free today's slot.
		await cancelSupplyOrder(u, a.order.id, day2);
		await expect(
			buySupplyOffer(u, offerId, credits, key(), day2)
		).rejects.toMatchObject({ code: "LIMIT_REACHED" });
		// Today's order does.
		await cancelSupplyOrder(u, b.order.id, day2);
		await buySupplyOffer(u, offerId, credits, key(), day2);
	});

	test("8 first orders of the day at once with a limit of 1: one order", async () => {
		const u = await makeUser({ credits: 10_000 });
		const offerId = await makeOffer({
			limitPeriod: "day",
			perPlayerLimit: 1,
			startsAt,
		});
		const day1 = at("2027-04-10T10:00:00.000Z");
		await buySupplyOffer(u, offerId, credits, key(), day1);
		const day2 = at("2027-04-11T00:00:00.000Z");
		const { ok, failed } = await race(8, () =>
			buySupplyOffer(u, offerId, credits, key(), day2)
		);
		expect(ok.length).toBeLessThanOrEqual(1);
		for (const error of failed) {
			expect(codeOf(error) === "LIMIT_REACHED" || isConflict(error)).toBe(true);
		}
		expect((await profileOf(u))?.credits).toBe(10_000 - 500 * (1 + ok.length));
	});
});

describe("gem prices and delivery days by rarity", () => {
	test("a Legendary drop sells for gems, takes 4 days and charges gems", async () => {
		await fixtures();
		const legendary = await makeItem({
			image: "https://example.com/legend.png",
			name: "Legend cry",
			price: 0,
			quality: "Legendary",
			type: "Death Cry",
		});
		const hat = await makeItem({
			name: "Legendary shop hat",
			price: 2800,
			quality: "Legendary",
		});
		await SupplyDropPoolEntryModel.create({ itemId: legendary });
		// The shelves were turned off above: on again, as staff would. That
		// fills today at once, so today skips both items.
		await putDropPlan(
			staff,
			"2027-09-30",
			{ pins: [], skips: [legendary, hat] },
			at("2027-09-30T11:00:00.000Z")
		);
		await updateDropSettings(
			staff,
			SUPPLY_DROP_DEFAULTS,
			at("2027-09-30T12:00:00.000Z")
		);
		await putDropPlan(
			staff,
			"2027-10-01",
			{ pins: [legendary, hat], skips: [] },
			at("2027-09-30T13:00:00.000Z")
		);
		const now = at("2027-10-01T00:00:10.000Z");
		await ensureDailyDrop({ now, random: seeded(5) });
		const offers = await offersOf("2027-10-01");
		const drop = offers.find((o) => String(o.items[0]?.itemId) === legendary);
		const deal = offers.find((o) => String(o.items[0]?.itemId) === hat);
		const { deals, rarities } = SUPPLY_DROP_DEFAULTS;
		// No Marketplace sales: the credit floor in gems, at least the gem floor.
		const gems = gemPrice(
			rarities.Legendary.floorPrice,
			rarities.Legendary.gemFloor ?? 0
		);
		expect(gems).toBe(3000);
		expect(drop?.currency).toBe("gems");
		expect(drop?.price).toBe(gems);
		expect(drop?.deliveryHours).toBe(4 * 24);
		// A Legendary deal stays in credits and takes 2 days.
		expect(deal?.currency).toBe("credits");
		expect(deal?.deliveryHours).toBe(deals.highTierDeliveryDays * 24);

		const row = await rotationOf("2027-10-01");
		const pick = row?.picks.find((p) => String(p.itemId) === legendary);
		expect(pick?.currency).toBe("gems");
		const admin = await getDropAdmin(now);
		const shown = admin.current?.picks.find((p) => p.id === legendary);
		expect(shown).toMatchObject({
			currency: "gems",
			deliveryDays: 4,
			price: 3000,
		});
		expect(admin.pool.find((p) => p.id === legendary)).toMatchObject({
			currency: "gems",
			price: 3000,
		});

		const u = await makeUser({ credits: 100, gems: 5000 });
		const bought = await buySupplyOffer(
			u,
			String(drop?._id),
			{ currency: "gems", price: gems },
			key(),
			now
		);
		expect(bought.order.currency).toBe("gems");
		expect(new Date(bought.order.deliverAt).getTime()).toBe(
			now.getTime() + 4 * 24 * 3_600_000
		);
		const wallet = await profileOf(u);
		expect(wallet?.gems).toBe(2000);
		expect(wallet?.credits).toBe(100);
		// The credit price is refused: the offer has one currency.
		await expect(
			buySupplyOffer(
				u,
				String(drop?._id),
				{ currency: "credits", price: gems },
				key(),
				now
			)
		).rejects.toMatchObject({ code: "PRICE_CHANGED" });
	});
});
