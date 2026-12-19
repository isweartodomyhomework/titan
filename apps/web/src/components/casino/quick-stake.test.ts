/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { pickByValue, quickShare, randomSafeCode } from "./quick-stake";

/** Always the same "random" number, so the picks are known. */
const fixed = (n: number) => () => n;

describe("quickShare", () => {
	test("takes the share of whole units", () => {
		expect(quickShare(500, 1)).toBe(500);
		expect(quickShare(500, 0.5)).toBe(250);
		expect(quickShare(505, 0.1)).toBe(50);
	});

	test("never rounds a stake down to nothing while one is possible", () => {
		expect(quickShare(4, 0.1)).toBe(1);
		expect(quickShare(0, 0.5)).toBe(0);
		expect(quickShare(0.9, 1)).toBe(0);
	});
});

describe("pickByValue", () => {
	const items = [
		{ id: "a", price: 500 },
		{ id: "b", price: 300 },
		{ id: "c", price: 150 },
		{ id: "d", price: 50 },
	];
	const sum = (list: { price: number }[]) =>
		list.reduce((s, i) => s + i.price, 0);

	test("All takes every item", () => {
		expect(pickByValue(items, 1).length).toBe(4);
	});

	test("a share never goes over that share of the value", () => {
		for (const r of [0, 0.3, 0.6, 0.99]) {
			const half = sum(pickByValue(items, 0.5, undefined, fixed(r)));
			const tenth = sum(pickByValue(items, 0.1, undefined, fixed(r)));
			expect(half).toBeLessThanOrEqual(500);
			expect(tenth).toBeLessThanOrEqual(100);
		}
	});

	test("keeps to the item limit", () => {
		expect(pickByValue(items, 1, 2).length).toBe(2);
	});

	test("nothing fits when every item is worth more than the share", () => {
		expect(pickByValue([{ id: "a", price: 900 }], 0.5)).toEqual([]);
	});
});

describe("randomSafeCode", () => {
	test("never picks a code that was tried", () => {
		const tried = new Set(Array.from({ length: 9999 }, (_, i) => i));
		expect(randomSafeCode(tried, fixed(0.5))).toBe(9999);
	});

	test("gives a code from 0000 to 9999", () => {
		expect(randomSafeCode(new Set(), fixed(0))).toBe(0);
		expect(randomSafeCode(new Set(), fixed(0.999_99))).toBe(9999);
	});

	test("null once every code was tried", () => {
		const all = new Set(Array.from({ length: 10_000 }, (_, i) => i));
		expect(randomSafeCode(all)).toBeNull();
	});
});
