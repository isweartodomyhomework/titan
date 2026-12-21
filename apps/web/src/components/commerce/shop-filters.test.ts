/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	DEFAULT_SHOP_FILTERS,
	kindParam,
	listsCatalogue,
	lookParam,
	parseShopFilters,
	SITE_LOOK_CATEGORY,
	SITE_SHELF_HREF,
	shopFiltersQuery,
	siteShopHref,
} from "./shop-filters";

describe("shop search without a category (#646)", () => {
	test("a search with no category looks through every category", () => {
		expect(parseShopFilters({ q: "Larper" }).category).toBe("Any");
	});
	test("browsing with no search still opens on the default", () => {
		expect(parseShopFilters({}).category).toBe(DEFAULT_SHOP_FILTERS.category);
	});
	test("a chosen category stays with a search", () => {
		expect(
			parseShopFilters({ category: "Name Tag", q: "Larper" }).category
		).toBe("Name Tag");
	});
	test("the URL round-trips: Any is implied, the default is written", () => {
		const any = { ...DEFAULT_SHOP_FILTERS, category: "Any", search: "Larper" };
		expect(shopFiltersQuery(any)).toBe("q=Larper");
		const chosen = { ...DEFAULT_SHOP_FILTERS, search: "Larper" };
		const qs = shopFiltersQuery(chosen);
		expect(qs).toBe("category=Consumable&q=Larper");
		const back = Object.fromEntries(new URLSearchParams(qs));
		expect(parseShopFilters(back).category).toBe("Consumable");
		expect(shopFiltersQuery(DEFAULT_SHOP_FILTERS)).toBe("");
	});
});

describe("the Site look shelf (#1140)", () => {
	test("is a category of its own that never asks the catalogue API", () => {
		const filters = parseShopFilters({ category: SITE_LOOK_CATEGORY });
		expect(filters.category).toBe(SITE_LOOK_CATEGORY);
		expect(listsCatalogue(filters)).toBe(false);
		expect(listsCatalogue(DEFAULT_SHOP_FILTERS)).toBe(true);
		expect(listsCatalogue({ category: "Any" })).toBe(true);
	});
	test("an item's link opens the shelf with that item, and round-trips", () => {
		const href = siteShopHref("wardrobe:taunt-kazotsky");
		expect(href.startsWith("/shop?")).toBe(true);
		const params = Object.fromEntries(
			new URL(href, "https://titan.tf").searchParams
		);
		const filters = parseShopFilters(params);
		expect(filters.category).toBe(SITE_LOOK_CATEGORY);
		expect(lookParam(params)).toBe("wardrobe:taunt-kazotsky");
		const qs = shopFiltersQuery(filters, lookParam(params));
		const back = Object.fromEntries(new URLSearchParams(qs));
		expect(back).toEqual(params);
	});
	test("the shelf's kind round-trips, and only on the shelf (#933)", () => {
		const params = { category: SITE_LOOK_CATEGORY, kind: "hat" };
		const filters = parseShopFilters(params);
		expect(kindParam(params)).toBe("hat");
		const back = new URLSearchParams(
			shopFiltersQuery(filters, null, kindParam(params))
		);
		expect(Object.fromEntries(back)).toEqual(params);
		expect(shopFiltersQuery(DEFAULT_SHOP_FILTERS, null, "hat")).toBe("");
		expect(kindParam({})).toBeNull();
	});
	test("a look param without a category still opens the shelf", () => {
		expect(parseShopFilters({ look: "flair:hat-party" }).category).toBe(
			SITE_LOOK_CATEGORY
		);
		expect(lookParam({})).toBeNull();
		expect(lookParam({ look: "" })).toBeNull();
	});
	test("the shelf link opens the shelf", () => {
		const params = Object.fromEntries(
			new URL(SITE_SHELF_HREF, "https://titan.tf").searchParams
		);
		expect(parseShopFilters(params).category).toBe(SITE_LOOK_CATEGORY);
	});
});
