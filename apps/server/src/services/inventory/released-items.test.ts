// Released shop items (#928 Encore Ticket): the ensure job lists an item only
// once the game contract knows its function, adds it once, and leaves staff
// edits alone. The listing is a normal shop consumable.
import { describe, expect, test } from "bun:test";

import { StoreItemModel } from "@hype/db";
import { shopCatalogFilter } from "../commerce/items";
import { RELEASED_CARDS } from "./card-series";
import { setupInventoryDatabase } from "./inventory.fixtures";
import {
	deliverableItems,
	ENCORE_TICKET,
	ENCORE_TICKET_ID,
	ensureReleasedItems,
	GOLDEN_KEY_ID,
	HORSEMANN_EGG_ID,
	MAP_BALLOT_ID,
	PARTY_POPPER_ID,
	RELEASED_ITEMS,
} from "./released-items";

setupInventoryDatabase();

describe("released items (#928, #930)", () => {
	test("each item is a priced consumable with its own legacy id", () => {
		const ids = RELEASED_ITEMS.map((i) => i.legacyId);
		expect(new Set(ids).size).toBe(ids.length);
		const cards = new Set(RELEASED_CARDS.map((c) => c.legacyId));
		for (const item of RELEASED_ITEMS) {
			expect(cards.has(item.legacyId)).toBe(false);
			expect(item.type).toBe("Consumable");
			expect(item.price).toBeGreaterThan(0);
			expect(item.function.startsWith("Item_")).toBe(true);
			expect(item.image.startsWith("art/items/")).toBe(true);
		}
		expect(ENCORE_TICKET.legacyId).toBe(ENCORE_TICKET_ID);
		expect(ENCORE_TICKET.price).toBe(2999);
		expect(ENCORE_TICKET.description).toContain("takes over");
		expect(RELEASED_ITEMS.map((i) => i.function)).toEqual([
			"Item_EncoreTicket",
			"Item_MapBallot",
			"Item_HorsemannEgg",
			"Item_GoldenKey",
			"Item_PartyPopper",
		]);
	});

	test("the #930 batch is on sale once the game contract knows it", () => {
		expect(deliverableItems().map((i) => i.legacyId)).toEqual([
			ENCORE_TICKET_ID,
			MAP_BALLOT_ID,
			HORSEMANN_EGG_ID,
			GOLDEN_KEY_ID,
			PARTY_POPPER_ID,
		]);
	});

	test("an item waits until the game contract knows its function", async () => {
		expect(deliverableItems(RELEASED_ITEMS, [])).toEqual([]);
		expect(
			await ensureReleasedItems(deliverableItems(RELEASED_ITEMS, []))
		).toBe(0);
		expect(
			await StoreItemModel.countDocuments({ legacyId: ENCORE_TICKET_ID })
		).toBe(0);
		expect(
			deliverableItems(RELEASED_ITEMS, ["Item_EncoreTicket"]).map((i) => i.name)
		).toEqual(["Encore Ticket"]);
	});

	test("ensure adds the item once, as a shop consumable, and keeps staff edits", async () => {
		const ready = deliverableItems(RELEASED_ITEMS, ["Item_EncoreTicket"]);
		expect(await ensureReleasedItems(ready)).toBe(1);
		expect(await ensureReleasedItems(ready)).toBe(0);
		const row = await StoreItemModel.findOne({
			legacyId: ENCORE_TICKET_ID,
		}).lean();
		expect(row?.type).toBe("Consumable");
		expect(row?.function).toBe("Item_EncoreTicket");
		expect(row?.quality).toBe("Rare");
		expect(row?.price).toBe(2999);
		expect(row?.searchName).toBe("RARE ENCORE TICKET");
		expect(
			await StoreItemModel.countDocuments({
				...shopCatalogFilter,
				legacyId: ENCORE_TICKET_ID,
			})
		).toBe(1);
		await StoreItemModel.updateOne(
			{ legacyId: ENCORE_TICKET_ID },
			{ price: 1999 }
		);
		expect(await ensureReleasedItems(ready)).toBe(0);
		const edited = await StoreItemModel.findOne({
			legacyId: ENCORE_TICKET_ID,
		}).lean();
		expect(edited?.price).toBe(1999);
	});
});
