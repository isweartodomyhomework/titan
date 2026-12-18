// Series 2 trading cards (#350): the ensure job adds the set once, and the set
// list, crafting, the collection book and the timer card roll all see it.
import { beforeEach, describe, expect, test } from "bun:test";

import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import { rollTradingCard } from "../game/economy/loot";
import { ensureCardSeries, SERIES_2_CARDS } from "./card-series";
import { CARD_SERIES } from "./catalog";
import { craftSet } from "./chests";
import { collectionBook } from "./collection-book";
import { COLLECTION_EVENTS } from "./collection-data";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import type { Owner } from "./items";
import { listCardSeries } from "./queries";
import { grantItems } from "./testing";

const ART_URL = /^https:\/\/media\.titan\.tf\/cards\/series2\/[a-z0-9_]+\.png$/;
const SERIES_2_NAME = /^Trading Card Series 2: /;

setupInventoryDatabase();

let owner: Owner;
beforeEach(() => {
	owner = currentOwner();
});

describe("trading card series 2 (#350)", () => {
	test("the set is 8 map cards with art, in the series 2 id range", () => {
		const series = CARD_SERIES.find((s) => s.id === 2);
		expect(series?.title).toBe("Series 2: Titan Maps");
		expect(series?.set.ranges).toEqual([[3801, 3808]]);
		expect(SERIES_2_CARDS).toHaveLength(8);
		for (const card of SERIES_2_CARDS) {
			expect(card.legacyId).toBeGreaterThanOrEqual(3801);
			expect(card.legacyId).toBeLessThanOrEqual(3808);
			expect(card.name.startsWith("Trading Card Series 2: ")).toBe(true);
			expect(card.image).toMatch(ART_URL);
		}
		expect(new Set(SERIES_2_CARDS.map((c) => c.legacyId)).size).toBe(8);
		expect(COLLECTION_EVENTS.find((e) => e.key === "cards-2")?.set).toEqual({
			ranges: [[3801, 3808]],
		});
	});

	test("ensure adds the cards once and leaves staff edits alone", async () => {
		expect(await ensureCardSeries()).toBe(8);
		expect(await ensureCardSeries()).toBe(0);
		const plaza = await StoreItemModel.findOne({ legacyId: 3801 }).lean();
		expect(plaza?.type).toBe("Trading Card");
		expect(plaza?.quality).toBe("Legendary");
		expect(plaza?.isTradable).toBe(true);
		expect(plaza?.searchName).toBe(
			"LEGENDARY TRADING CARD SERIES 2: ORANGE PLAZA"
		);
		await StoreItemModel.updateOne(
			{ legacyId: 3801 },
			{ description: "edited" }
		);
		await ensureCardSeries();
		expect(
			(await StoreItemModel.findOne({ legacyId: 3801 }).lean())?.description
		).toBe("edited");
		expect(await StoreItemModel.countDocuments({ type: "Trading Card" })).toBe(
			8
		);
	});

	test("two API instances racing add each card once", async () => {
		const added = await Promise.all([ensureCardSeries(), ensureCardSeries()]);
		expect(added[0] + added[1]).toBe(8);
		expect(await StoreItemModel.countDocuments({ type: "Trading Card" })).toBe(
			8
		);
	});

	test("the set page, crafting, the book and the card drop see series 2", async () => {
		await ensureCardSeries();
		const sets = await listCardSeries(owner.userId);
		const s2 = sets.find((s) => s.id === 2);
		expect(s2?.total).toBe(8);
		expect(s2?.cards[0]?.fullImage).toBe(
			"https://media.titan.tf/cards/series2/orange_plaza_full.jpg"
		);
		// crafting needs one of each card
		await Promise.all(
			["Uncommon", "Rare", "Epic", "Legendary"].map((quality) =>
				makeItem({ price: 100, quality })
			)
		);
		await expect(craftSet(owner, 2)).rejects.toThrow();
		const cards = await StoreItemModel.find({
			legacyId: { $gte: 3801, $lte: 3808 },
		}).lean();
		await Promise.all(cards.map((card) => grantItems(owner, card._id)));
		expect(
			(await listCardSeries(owner.userId)).find((s) => s.id === 2)?.craftable
		).toBe(true);
		const book = await collectionBook(owner.userId, "book", true);
		expect(book.sections.some((s) => s.title === "Series 2: Titan Maps")).toBe(
			true
		);
		const rewards = await craftSet(owner, 2);
		expect(rewards).toHaveLength(10);
		expect(
			await InventoryItemModel.countDocuments({
				itemId: { $in: cards.map((c) => c._id) },
			})
		).toBe(0);
		// the play-time card roll can give a series 2 card
		const session = await mongoose.startSession();
		const rolled = await rollTradingCard({ session });
		await session.endSession();
		expect(rolled?.name).toMatch(SERIES_2_NAME);
	});
});
