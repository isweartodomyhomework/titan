import { describe, expect, test } from "bun:test";

import { addAll, itemsLine } from "./pick-limit";

const rows = (n: number, from = 0) =>
	Array.from({ length: n }, (_, i) => ({ id: `i${from + i}` }));

describe("addAll", () => {
	test("adds every shown item that is not picked yet, in order", () => {
		expect(addAll(["i1"], rows(3))).toEqual({
			ids: ["i1", "i0", "i2"],
			left: 0,
		});
	});

	test("stops at the limit and says how many did not fit", () => {
		const picked = rows(1190).map((r) => r.id);
		const out = addAll(picked, rows(1300), 1200);
		expect(out.ids).toHaveLength(1200);
		expect(new Set(out.ids).size).toBe(1200);
		expect(out.left).toBe(100);
	});

	test("1,200 items fit under the giveaway limit at once", () => {
		const out = addAll([], rows(1200), 5000);
		expect(out.ids).toHaveLength(1200);
		expect(out.left).toBe(0);
	});
});

describe("itemsLine", () => {
	test("names the count and the limit", () => {
		expect(itemsLine(1200, 5000)).toBe("1,200 of up to 5,000 items");
		expect(itemsLine(0, 5000)).toBe("0 of up to 5,000 items");
	});

	test("says what to remove above the limit", () => {
		expect(itemsLine(5025, 5000)).toBe(
			"A giveaway can hold at most 5,000 items. Remove 25 to create it."
		);
	});

	test("without a known limit, just the count", () => {
		expect(itemsLine(1, undefined)).toBe("1 item");
		expect(itemsLine(2, undefined)).toBe("2 items");
	});
});
