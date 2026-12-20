import { describe, expect, test } from "bun:test";

import { CHIPS_FOLDED, chipsFold, shownChips } from "./category-chips-model";

const many = Array.from({ length: 30 }, (_, i) => `Type ${i}`);

describe("category chips fold behind Show all", () => {
	test("a long row shows the first chips until it is opened", () => {
		expect(shownChips(many, "Type 0", false)).toEqual(
			many.slice(0, CHIPS_FOLDED)
		);
		expect(shownChips(many, "Type 0", true)).toEqual(many);
	});

	test("the chosen category stays in view while folded", () => {
		expect(shownChips(many, "Type 20", false)).toEqual([
			...many.slice(0, CHIPS_FOLDED),
			"Type 20",
		]);
	});

	test("a category the row does not have adds nothing (Favourites on)", () => {
		expect(shownChips(many, "", false)).toEqual(many.slice(0, CHIPS_FOLDED));
	});

	test("a short row never folds, nor one that would hide a single chip", () => {
		const short = many.slice(0, CHIPS_FOLDED + 1);
		expect(chipsFold(short.length)).toBe(false);
		expect(shownChips(short, "Type 0", false)).toEqual(short);
		expect(chipsFold(CHIPS_FOLDED + 2)).toBe(true);
	});
});
