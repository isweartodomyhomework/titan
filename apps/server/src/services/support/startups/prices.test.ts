import { describe, expect, test } from "bun:test";
import { keysFor } from "../constants";
import { pricesTable } from "../help/live";
import { pickHostingPlan, termCents } from "./prices";

// The shape of Alchemy's GET /api/catalog plans (trimmed).
const catalog = {
	plans: [
		{
			id: "ember",
			memoryMb: 8192,
			name: "Medium",
			priceMonthlyCents: 4299,
			recommendedFor: ["minecraft-java", "tf2"],
			sellable: true,
			vcpu: 4,
		},
		{
			id: "spark",
			memoryMb: 4096,
			name: "Small",
			priceMonthlyCents: 2399,
			recommendedFor: ["minecraft-java", "tf2"],
			sellable: true,
			vcpu: 2,
		},
		{
			id: "mini",
			memoryMb: 2048,
			name: "Tiny",
			priceMonthlyCents: 999,
			recommendedFor: ["minecraft-java"],
			sellable: true,
			vcpu: 1,
		},
		{
			id: "inferno",
			memoryMb: 16_384,
			name: "Large Dedicated",
			priceMonthlyCents: 100,
			recommendedFor: ["tf2"],
			sellable: false,
			vcpu: 8,
		},
	],
};

describe("sponsored prices (#672)", () => {
	test("picks the cheapest sellable plan made for TF2", () => {
		expect(pickHostingPlan(catalog)).toEqual({
			id: "spark",
			memoryMb: 4096,
			monthlyCents: 2399,
			name: "Small",
			vcpu: 2,
		});
	});

	test("an empty or broken catalog has no plan", () => {
		expect(pickHostingPlan(null)).toBeNull();
		expect(pickHostingPlan({ plans: "x" })).toBeNull();
		expect(pickHostingPlan({ plans: [{ id: "spark" }] })).toBeNull();
	});

	test("a term is the monthly price times its months", () => {
		const small = pickHostingPlan(catalog);
		if (!small) {
			throw new Error("no plan");
		}
		expect(termCents(small, "Monthly")).toBe(2399);
		expect(termCents(small, "Biannually")).toBe(14_394);
		expect(termCents(small, "Annually")).toBe(28_788);
	});

	test("keys cover the price at the key rate, rounded up", () => {
		expect(keysFor(2399, 300)).toBe(8);
		expect(keysFor(2400, 300)).toBe(8);
		expect(keysFor(2401, 300)).toBe(9);
		expect(keysFor(2399, null)).toBeNull();
		expect(keysFor(0, 300)).toBeNull();
	});

	test("the help article table shows every term", () => {
		const hosting = pickHostingPlan(catalog);
		if (!hosting) {
			throw new Error("no plan");
		}
		const table = pricesTable({
			hosting,
			keyCents: 300,
			plans: [
				{
					cents: 2399,
					id: "Monthly",
					itemId: "startup_monthly",
					keys: 8,
					months: 1,
				},
				{
					cents: 14_394,
					id: "Biannually",
					itemId: "startup_biannually",
					keys: null,
					months: 6,
				},
			],
		});
		expect(table).toContain("| Monthly | $23.99 USD or 8 TF2 keys | 1 month |");
		expect(table).toContain("| Biannually | $143.94 USD | 6 months |");
		expect(table).toContain("Small hosting plan (4 GB of memory)");
	});
});
