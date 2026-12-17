import { describe, expect, test } from "bun:test";

import { rebirthBoost, rebirthMark, rebirthRule } from "./rebirth";

describe("rebirth rules", () => {
	test("each rebirth needs a higher level, from the fifth on it stays", () => {
		expect([1, 2, 3, 4, 5, 6, 40].map((n) => rebirthRule(n).level)).toEqual([
			150, 225, 300, 375, 450, 450, 450,
		]);
	});

	test("the boost grows to 3x at the fourth and stops there", () => {
		expect([0, 1, 2, 3, 4, 5, 50].map(rebirthBoost)).toEqual([
			1, 1.5, 2, 2.5, 3, 3, 3,
		]);
	});

	test("no rebirth: no boost and no mark, whatever is stored", () => {
		for (const none of [undefined, null, 0, -1, Number.NaN]) {
			expect(rebirthBoost(none)).toBe(1);
			expect(rebirthMark(none)).toBeNull();
		}
		expect(rebirthMark(12)).toBe("R12");
	});
});
