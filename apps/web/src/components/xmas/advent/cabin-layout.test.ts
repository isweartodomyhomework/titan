/// <reference types="bun" />
// The fireplace room's 25 presents: one per day, every one inside the room
// and big enough to tap, and the days mixed over the spots.
import { describe, expect, test } from "bun:test";

import { cabinPresents, placedPresent, SCENE } from "./cabin-layout";
import { WRAPS } from "./present-wraps";

describe("cabinPresents", () => {
	const presents = cabinPresents();

	test("one present for each day from 1 to 25", () => {
		const days = presents.map((p) => p.day).sort((a, b) => a - b);
		expect(days).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
	});

	test("every present sits inside the room", () => {
		for (const { box } of presents) {
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.y).toBeGreaterThanOrEqual(0);
			expect(box.x + box.w).toBeLessThanOrEqual(SCENE.width);
			expect(box.y + box.h).toBeLessThanOrEqual(SCENE.height);
		}
	});

	test("every present is big enough to tap on a phone", () => {
		// The room is at least 46rem wide on a phone, so 1 unit is about 0.6px.
		for (const { box } of presents) {
			expect(Math.min(box.w, box.h)).toBeGreaterThanOrEqual(40);
		}
	});

	test("every present has a paper that exists", () => {
		for (const { wrap } of presents) {
			expect(WRAPS[wrap]).toBeDefined();
		}
	});

	test("the days are not laid out in order", () => {
		const inOrder = presents.every(
			(p, i) => i === 0 || (presents[i - 1]?.day ?? 0) < p.day
		);
		expect(inOrder).toBe(false);
	});

	test("placedPresent finds a day's present", () => {
		expect(placedPresent(25)?.spot).toBe("rug");
		expect(placedPresent(26)).toBeUndefined();
	});
});
