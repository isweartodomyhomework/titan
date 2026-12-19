/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { podiumPlaces } from "./vote-podium";

const rows = (...values: number[]) =>
	values.map((value, i) => ({ id: `o${i}`, value }));

describe("podiumPlaces", () => {
	test("the top three counts get gold, silver and bronze", () => {
		const places = podiumPlaces(rows(4, 9, 1, 6, 2));
		expect(places.get("o1")).toBe(1);
		expect(places.get("o3")).toBe(2);
		expect(places.get("o0")).toBe(3);
		expect(places.has("o4")).toBe(false);
		expect(places.has("o2")).toBe(false);
	});

	test("ties share a place and skip the next one", () => {
		const places = podiumPlaces(rows(5, 5, 3, 2));
		expect(places.get("o0")).toBe(1);
		expect(places.get("o1")).toBe(1);
		expect(places.get("o2")).toBe(3);
		expect(places.has("o3")).toBe(false);
	});

	test("options without votes get no medal", () => {
		expect(podiumPlaces(rows(0, 0)).size).toBe(0);
		expect([...podiumPlaces(rows(2, 0)).keys()]).toEqual(["o0"]);
	});
});
