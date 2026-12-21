/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { pairRivals } from "./guilds-rivals-rules";
import { SEASON_POINT_XP, seasonScoreOf } from "./guilds-rules";

const f = (
	id: string,
	average: number,
	active: number,
	lastRivalId?: string,
	members?: number
) => ({ active, average, id, lastRivalId, members });

/** Every guild id that has a rival (both sides of a pair, the one-way side). */
const covered = (result: ReturnType<typeof pairRivals>) =>
	new Set([...result.pairs.flat(), ...result.extra.map(([a]) => a)]);

describe("rival matching", () => {
	test("pairs the closest guilds and never one guild twice", () => {
		const { alone, extra, pairs } = pairRivals([
			f("a", 60_000, 20),
			f("b", 58_000, 19),
			f("c", 30_000, 9),
			f("d", 29_000, 10),
		]);
		expect(pairs).toEqual([
			["a", "b"],
			["c", "d"],
		]);
		expect(alone).toEqual([]);
		expect(extra).toEqual([]);
	});

	test("prefers a guild with a similar number of active members", () => {
		const { pairs } = pairRivals([
			f("a", 50_000, 15),
			f("big", 49_000, 45),
			f("same", 48_500, 15),
			f("d", 47_000, 44),
		]);
		expect(pairs).toContainEqual(["a", "same"]);
		expect(pairs).toContainEqual(["big", "d"]);
	});

	test("not the same rival two weeks in a row", () => {
		const { pairs } = pairRivals([
			f("a", 50_000, 15, "b"),
			f("b", 49_900, 15, "a"),
			f("c", 46_000, 15),
			f("d", 45_000, 15),
		]);
		expect(pairs).toContainEqual(["a", "c"]);
		expect(pairs).toContainEqual(["b", "d"]);
	});

	test("outside the score band the nearest guild is still a rival", () => {
		const { alone, pairs } = pairRivals([
			f("strong", 80_000, 30),
			f("weak", 20_000, 12),
		]);
		expect(pairs).toEqual([["strong", "weak"]]);
		expect(alone).toEqual([]);
	});

	test("guilds that scored nothing last week get rivals too (#1207)", () => {
		// Prod, week of 14 Dec 2026: one guild of seven scored, so nobody was paired.
		const result = pairRivals([
			f("top", 100, 1, undefined, 4),
			f("p4", 0, 0, undefined, 4),
			f("p3", 0, 0, undefined, 3),
			f("p2a", 0, 0, undefined, 2),
			f("p2b", 0, 0, undefined, 2),
			f("p1a", 0, 0, undefined, 1),
			f("p1b", 0, 0, undefined, 1),
		]);
		expect(result.pairs).toHaveLength(3);
		expect(result.extra).toHaveLength(1);
		expect(result.alone).toEqual([]);
		expect(covered(result).size).toBe(7);
		// Equal scores: the closest size wins.
		expect(result.pairs).toContainEqual(["p4", "p3"]);
	});

	test("an odd guild faces the nearest paired guild one way", () => {
		const { alone, extra, pairs } = pairRivals([
			f("a", 10_000, 8),
			f("b", 9800, 8),
			f("c", 9700, 8),
		]);
		expect(pairs).toEqual([["a", "b"]]);
		expect(extra).toEqual([["c", "b"]]);
		expect(alone).toEqual([]);
	});

	test("last week's rival only when nobody else is left", () => {
		const { pairs } = pairRivals([f("a", 500, 3, "b"), f("b", 500, 3, "a")]);
		expect(pairs).toEqual([["a", "b"]]);
	});

	test("a guild made mid-week faces a guild paired earlier", () => {
		const { alone, extra, pairs } = pairRivals(
			[f("new", 0, 0, undefined, 1)],
			[f("x", 900, 5, undefined, 6), f("y", 0, 0, undefined, 1)]
		);
		expect(pairs).toEqual([]);
		expect(extra).toEqual([["new", "y"]]);
		expect(alone).toEqual([]);
	});

	test("a guild with no other guild at all is alone", () => {
		expect(pairRivals([f("solo", 10, 1)])).toEqual({
			alone: ["solo"],
			extra: [],
			pairs: [],
		});
		expect(pairRivals([])).toEqual({ alone: [], extra: [], pairs: [] });
	});
});

describe("season score", () => {
	test("season XP plus each weekly point at SEASON_POINT_XP", () => {
		expect(seasonScoreOf(6_258_855, 100)).toBe(
			6_258_855 + 100 * SEASON_POINT_XP
		);
		expect(seasonScoreOf(0, 0)).toBe(0);
	});

	test("never negative, whole numbers only", () => {
		expect(seasonScoreOf(-50, -2)).toBe(0);
		expect(seasonScoreOf(10.9, 1.5)).toBe(10 + SEASON_POINT_XP);
	});
});
