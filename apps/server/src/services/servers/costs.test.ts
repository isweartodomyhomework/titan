import { describe, expect, test } from "bun:test";

import { costProgress } from "./costs";

describe("costProgress (#954)", () => {
	test("no real monthly cost: nothing to show, no goal", () => {
		for (const cost of [null, 0, -5, Number.NaN]) {
			expect(costProgress(49.5, cost)).toEqual({
				available: false,
				goal: 0,
				goalCents: 0,
				percent: 0,
				width: 0,
			});
		}
	});

	test("a real cost: raised against it, bar clamped to 5..100", () => {
		expect(costProgress(25, 100)).toEqual({
			available: true,
			goal: 100,
			goalCents: 10_000,
			percent: 25,
			width: 25,
		});
		expect(costProgress(1, 100).width).toBe(5);
		expect(costProgress(300, 100)).toMatchObject({ percent: 300, width: 100 });
	});
});
