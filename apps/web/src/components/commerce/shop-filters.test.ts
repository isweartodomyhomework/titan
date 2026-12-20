/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	DEFAULT_SHOP_FILTERS,
	parseShopFilters,
	shopFiltersQuery,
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
