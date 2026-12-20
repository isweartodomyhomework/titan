/// <reference types="bun" />
// Site look items in the shop (#1140): every item the Loadout shows a price
// for has a shop entry at that price, and nothing earned is sold.
import { describe, expect, test } from "bun:test";
import { FLAIR, flairPriceCents } from "@hype/contracts/flair-catalog";
import { priceCents, WARDROBE } from "@hype/contracts/wardrobe-catalog";

import {
	findSiteShopItem,
	SITE_SHOP_ITEMS,
	searchSiteShop,
	siteShopItems,
	siteShopRef,
} from "./site-shop";

describe("site look items in the shop", () => {
	test("every Flair item with a price has an entry at that price", () => {
		const priced = FLAIR.filter((i) => flairPriceCents(i) !== null);
		expect(priced.length).toBeGreaterThan(0);
		for (const item of priced) {
			const entry = findSiteShopItem(siteShopRef("flair", item.id));
			expect(entry?.priceCents).toBe(flairPriceCents(item) ?? -1);
		}
	});
	test("every Wardrobe item has an entry at its catalogue price", () => {
		for (const item of WARDROBE) {
			const entry = findSiteShopItem(siteShopRef("wardrobe", item.id));
			expect(entry?.priceCents).toBe(priceCents(item));
		}
	});
	test("no earned, season, event, birthday or medal item is sold", () => {
		for (const entry of SITE_SHOP_ITEMS) {
			if (entry.source !== "flair") {
				continue;
			}
			expect(entry.flair.source.kind).toBe("shop");
			expect(entry.flair.season).toBeUndefined();
			expect(entry.flair.event).toBeUndefined();
			expect(entry.flair.birthday).toBeUndefined();
		}
		for (const item of FLAIR.filter((i) => flairPriceCents(i) === null)) {
			expect(findSiteShopItem(siteShopRef("flair", item.id))).toBeUndefined();
		}
	});
	test("refs are unique and every price is positive", () => {
		const refs = SITE_SHOP_ITEMS.map((i) => i.ref);
		expect(new Set(refs).size).toBe(refs.length);
		for (const entry of SITE_SHOP_ITEMS) {
			expect(entry.priceCents).toBeGreaterThan(0);
		}
	});
	test("an unknown or empty ref is no entry", () => {
		expect(findSiteShopItem("flair:no-such-item")).toBeUndefined();
		expect(findSiteShopItem(null)).toBeUndefined();
		expect(findSiteShopItem("")).toBeUndefined();
	});
	test("search finds items by name and kind, any case", () => {
		expect(searchSiteShop("kazotsky").map((i) => i.id)).toEqual([
			"taunt-kazotsky",
		]);
		const unusual = searchSiteShop("UNUSUAL");
		expect(unusual.length).toBeGreaterThan(0);
		expect(
			unusual.every((i) => i.kindLabel.toLowerCase().includes("unusual"))
		).toBe(true);
		const backdrops = searchSiteShop("backdrop");
		expect(backdrops.length).toBeGreaterThan(0);
		expect(searchSiteShop("")).toHaveLength(SITE_SHOP_ITEMS.length);
		expect(searchSiteShop("zzzz no such item")).toEqual([]);
	});
	test("the Wardrobe's items are left out while its flag is off", () => {
		expect(siteShopItems(false).some((i) => i.source === "wardrobe")).toBe(
			false
		);
		expect(siteShopItems(true)).toBe(SITE_SHOP_ITEMS);
	});
});
