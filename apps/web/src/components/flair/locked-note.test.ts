/// <reference types="bun" />
// The Loadout's locked tiles (#1140): an item sold for credits links to its
// own Shop entry; an earned one says how to earn it and links nowhere.
import { describe, expect, test } from "bun:test";
import { FLAIR, flairPriceCents } from "@hype/contracts/flair-catalog";
import { WARDROBE } from "@hype/contracts/wardrobe-catalog";

import {
	lookParam,
	parseShopFilters,
	SITE_LOOK_CATEGORY,
} from "@/components/commerce/shop-filters";
import { findSiteShopItem } from "@/components/commerce/site-shop";

import { flairLockedNote, wardrobeNote } from "./look-picker";

/** The shop entry a link opens, if it is one. */
const entryOf = (href: string) => {
	const params = Object.fromEntries(
		new URL(href, "https://titan.tf").searchParams
	);
	expect(parseShopFilters(params).category).toBe(SITE_LOOK_CATEGORY);
	return findSiteShopItem(lookParam(params));
};

describe("locked tile notes", () => {
	test("a Flair item for sale links to its own Shop entry", () => {
		const sold = FLAIR.filter((i) => flairPriceCents(i) !== null);
		expect(sold.length).toBeGreaterThan(0);
		for (const item of sold) {
			const note = flairLockedNote(item, undefined);
			expect(note.text).toContain("Sold in the Shop for");
			expect(note.href?.startsWith("/shop?")).toBe(true);
			const entry = entryOf(note.href ?? "");
			expect(entry?.id).toBe(item.id);
			expect(entry?.priceCents).toBe(flairPriceCents(item) ?? -1);
		}
	});
	test("an earned Flair item says how to earn it, with no link", () => {
		const earned = FLAIR.filter((i) => flairPriceCents(i) === null);
		expect(earned.length).toBeGreaterThan(0);
		for (const item of earned) {
			const note = flairLockedNote(item, undefined);
			expect(note.text.length).toBeGreaterThan(0);
			expect(note.text).not.toContain("Shop");
			expect(note.href).toBeUndefined();
		}
	});
	test("a Wardrobe item links to its Shop entry until owned", () => {
		for (const item of WARDROBE) {
			const locked = wardrobeNote(item, false);
			expect(entryOf(locked.href ?? "")?.id).toBe(item.id);
			expect(wardrobeNote(item, true).href).toBe("/loadout?tab=cosmetics");
		}
	});
});
