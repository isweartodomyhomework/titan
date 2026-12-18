// Supply Store daily rotation, the pure rules: how many items, which ones,
// their price, discount and stock. No database.
import { describe, expect, test } from "bun:test";

import { SUPPLY_DROP_DEFAULTS } from "@hype/contracts/supply-drop";

import type { RandomInt } from "../daily-sales-pick";
import {
	type DealCandidate,
	dealDiscountSteps,
	dealPrice,
	dealStock,
	dealTier,
	dropPrice,
	medianOf,
	nicePrice,
	pickDeals,
	pickDrop,
	rollCount,
} from "./daily-drop-pick";

/** A repeatable RandomInt (Park-Miller). */
function seeded(seed: number): RandomInt {
	let state = seed + 1;
	return (n) => {
		state = (state * 48_271) % 2_147_483_647;
		return Math.floor((state / 2_147_483_647) * n);
	};
}

const { deals } = SUPPLY_DROP_DEFAULTS;
const ids = (n: number, prefix = "i") =>
	Array.from({ length: n }, (_, i) => `${prefix}${String(i).padStart(3, "0")}`);
const shop = (n: number): DealCandidate[] =>
	ids(n).map((id, i) => ({ id, price: 1000 + i * 100 }));

describe("rollCount", () => {
	test("stays within the smallest and largest drop and reaches both", () => {
		const random = seeded(1);
		const seen = new Set<number>();
		for (let i = 0; i < 500; i += 1) {
			seen.add(rollCount({ maxCount: 6, minCount: 4 }, random));
		}
		expect([...seen].sort()).toEqual([4, 5, 6]);
		expect(rollCount({ maxCount: 3, minCount: 3 }, random)).toBe(3);
	});
});

describe("pickDrop", () => {
	const pool = ids(20).map((id) => ({ id, price: 500, weight: 10 }));

	test("draws the asked number of distinct items", () => {
		const choice = pickDrop(pool, { count: 6 }, seeded(2));
		expect(choice.ids).toHaveLength(6);
		expect(new Set(choice.ids).size).toBe(6);
		expect(choice.target).toBe(6);
	});

	test("never picks recent, skipped, weight 0 or unpriced items", () => {
		const recent = new Set(ids(10));
		const skips = new Set(["i010", "i011"]);
		const candidates = [
			...pool,
			{ id: "zero", price: 500, weight: 0 },
			{ id: "nop", price: null, weight: 100 },
		];
		for (let seed = 0; seed < 50; seed += 1) {
			const choice = pickDrop(
				candidates,
				{ count: 8, recent, skips },
				seeded(seed)
			);
			for (const id of choice.ids) {
				expect(recent.has(id) || skips.has(id)).toBe(false);
				expect(["zero", "nop"]).not.toContain(id);
			}
			expect(choice.ids).toHaveLength(8);
		}
	});

	test("pins come first, even when recent; unpriced pins are dropped", () => {
		const candidates = [...pool, { id: "nop", price: null, weight: 1 }];
		const choice = pickDrop(
			candidates,
			{ count: 4, pins: ["i005", "nop", "i001"], recent: new Set(["i005"]) },
			seeded(3)
		);
		expect(choice.ids.slice(0, 2)).toEqual(["i005", "i001"]);
		expect(choice.ids).toHaveLength(4);
		expect(choice.ids).not.toContain("nop");
	});

	test("a short pool gives a smaller drop, never a repeat", () => {
		const choice = pickDrop(pool.slice(0, 3), { count: 6 }, seeded(4));
		expect(choice.ids.sort()).toEqual(["i000", "i001", "i002"]);
	});

	test("rarer (lower weight) items come up less often", () => {
		const candidates = [
			{ id: "common", price: 500, weight: 45 },
			{ id: "rare", price: 500, weight: 2 },
		];
		const random = seeded(5);
		const firsts = { common: 0, rare: 0 };
		for (let i = 0; i < 2000; i += 1) {
			const [first] = pickDrop(candidates, { count: 1 }, random).ids;
			firsts[first as keyof typeof firsts] += 1;
		}
		expect(firsts.common).toBeGreaterThan(firsts.rare * 10);
		expect(firsts.rare).toBeGreaterThan(0);
	});
});

describe("drop prices", () => {
	test("nicePrice rounds up to a whole credit less a cent", () => {
		expect(nicePrice(1234)).toBe(1299);
		expect(nicePrice(1200)).toBe(1199);
		expect(nicePrice(5)).toBe(99);
	});

	test("the market median with the markup, never below the rarity floor", () => {
		expect(dropPrice(4999, null, 110)).toBe(4999);
		expect(dropPrice(4999, 1000, 110)).toBe(4999);
		expect(dropPrice(4999, 10_000, 110)).toBe(10_999);
		expect(dropPrice(4999, 0, 110)).toBe(4999);
	});

	test("medianOf", () => {
		expect(medianOf([])).toBeNull();
		expect(medianOf([3, 1, 2])).toBe(2);
		expect(medianOf([4, 1, 2, 3])).toBe(3);
	});
});

describe("deals", () => {
	test("the tier is the priciest share of the shop, priciest first", () => {
		const tier = dealTier(shop(20), 30);
		expect(tier).toHaveLength(6);
		expect(tier.map((c) => c.price)).toEqual([
			2900, 2800, 2700, 2600, 2500, 2400,
		]);
		expect(dealTier(shop(1), 30)).toHaveLength(1);
		expect(dealTier([], 30)).toEqual([]);
		// Equal prices are ordered by id, so the tier is stable.
		const tied = dealTier(
			[
				{ id: "b", price: 100 },
				{ id: "a", price: 100 },
			],
			50
		);
		expect(tied.map((c) => c.id)).toEqual(["a"]);
	});

	test("discount steps are multiples of 5 between the lowest and highest", () => {
		expect(dealDiscountSteps(deals)).toEqual([15, 20, 25, 30, 35, 40]);
		expect(dealDiscountSteps({ maxDiscount: 20, minDiscount: 20 })).toEqual([
			20,
		]);
	});

	test("dealPrice takes the discount off to the cent, at least 1", () => {
		expect(dealPrice(10_000, 15)).toBe(8500);
		expect(dealPrice(999, 40)).toBe(599);
		expect(dealPrice(1, 90)).toBe(1);
	});

	test("stock rises from the priciest (fewest) to the cheapest (most)", () => {
		expect(dealStock(0, 10, deals)).toBe(25);
		expect(dealStock(9, 10, deals)).toBe(100);
		expect(dealStock(20, 10, deals)).toBe(100);
		expect(dealStock(0, 1, deals)).toBe(25);
		const mid = dealStock(5, 10, deals);
		expect(mid).toBeGreaterThan(25);
		expect(mid).toBeLessThan(100);
		expect(mid % 5).toBe(0);
	});

	test("4 to 6 tier items, 15% to 40% off, bigger discounts rarer", () => {
		const tier = dealTier(shop(100), deals.topPercent);
		const random = seeded(6);
		const byDiscount = new Map<number, number>();
		for (let i = 0; i < 400; i += 1) {
			const picks = pickDeals(tier, deals, {}, random);
			expect(picks.length).toBeGreaterThanOrEqual(4);
			expect(picks.length).toBeLessThanOrEqual(6);
			expect(new Set(picks.map((p) => p.id)).size).toBe(picks.length);
			for (const pick of picks) {
				const shopItem = tier.find((c) => c.id === pick.id);
				expect(shopItem).toBeDefined();
				expect(pick.compareAtPrice).toBe(shopItem?.price as number);
				expect(pick.price).toBe(dealPrice(pick.compareAtPrice, pick.discount));
				expect(pick.price).toBeLessThan(pick.compareAtPrice);
				expect(pick.stock).toBeGreaterThanOrEqual(deals.minStock);
				expect(pick.stock).toBeLessThanOrEqual(deals.maxStock);
				byDiscount.set(pick.discount, (byDiscount.get(pick.discount) ?? 0) + 1);
			}
		}
		expect([...byDiscount.keys()].sort((a, b) => a - b)).toEqual([
			15, 20, 25, 30, 35, 40,
		]);
		expect(byDiscount.get(15) ?? 0).toBeGreaterThan(byDiscount.get(40) ?? 0);
	});

	test("recent and skipped items are left out; pins come first", () => {
		const tier = dealTier(shop(20), 50);
		const recent = new Set(tier.slice(0, 5).map((c) => c.id));
		const skips = new Set([tier[5]?.id as string]);
		const below = { id: "below", price: 500 };
		for (let seed = 0; seed < 30; seed += 1) {
			const picks = pickDeals(
				tier,
				deals,
				{ pinned: [below], recent, skips },
				seeded(seed)
			);
			expect(picks[0]?.id).toBe("below");
			// A pin below the tier gets the most units.
			expect(picks[0]?.stock).toBe(deals.maxStock);
			for (const pick of picks.slice(1)) {
				expect(recent.has(pick.id) || skips.has(pick.id)).toBe(false);
			}
		}
	});

	test("no candidates, no deals", () => {
		expect(pickDeals([], deals, {}, seeded(7))).toEqual([]);
	});
});
