import { describe, expect, test } from "bun:test";

import {
	legendBoardQuerySchema,
	legendLedgerQuerySchema,
	legendPercentile,
	legendPlayerStatsQuerySchema,
	legendShare,
} from "./legends-stats";

describe("legendPercentile", () => {
	test("the top of the board out-damaged everyone", () => {
		expect(legendPercentile(1, 200)).toEqual({
			percentile: 100,
			topPercent: 0.5,
		});
	});

	test("the last out-damaged no one", () => {
		expect(legendPercentile(200, 200)).toEqual({
			percentile: 0,
			topPercent: 100,
		});
	});

	test("a lone player is the top", () => {
		expect(legendPercentile(1, 1)).toEqual({
			percentile: 100,
			topPercent: 100,
		});
	});

	test("the middle", () => {
		// 3 of 5: out-damaged 2 of the 4 others; top 60%.
		expect(legendPercentile(3, 5)).toEqual({ percentile: 50, topPercent: 60 });
		// 2 of 3: 1 of 2 others; 66.67% rounds up to 66.7.
		expect(legendPercentile(2, 3)).toEqual({
			percentile: 50,
			topPercent: 66.7,
		});
	});

	test("percentile floors and top percent rounds up to 0.1", () => {
		// 1 of 1,001 others below = 99.9%; rank 2 of 1,001 = top 0.2%.
		expect(legendPercentile(2, 1001)).toEqual({
			percentile: 99.9,
			topPercent: 0.2,
		});
	});

	test("no board", () => {
		expect(legendPercentile(1, 0)).toEqual({ percentile: 0, topPercent: 100 });
		expect(legendPercentile(0, 10)).toEqual({ percentile: 0, topPercent: 100 });
	});
});

describe("legendShare", () => {
	test("a part of a total, 4 decimals", () => {
		expect(legendShare(1, 3)).toBe(0.3333);
		expect(legendShare(50, 200)).toBe(0.25);
	});

	test("nothing without a total or a part", () => {
		expect(legendShare(10, 0)).toBe(0);
		expect(legendShare(0, 10)).toBe(0);
		expect(legendShare(-5, 10)).toBe(0);
	});

	test("never above 1", () => {
		expect(legendShare(12, 10)).toBe(1);
	});
});

describe("queries", () => {
	test("the board defaults to damage, most first, 50 a page", () => {
		expect(legendBoardQuerySchema.parse({})).toEqual({
			limit: 50,
			order: "desc",
			page: 1,
			sort: "damage",
		});
		expect(
			legendBoardQuerySchema.parse({ limit: "10", page: "3", sort: "kills" })
		).toMatchObject({ limit: 10, page: 3, sort: "kills" });
		expect(legendBoardQuerySchema.safeParse({ limit: "500" }).success).toBe(
			false
		);
		expect(legendBoardQuerySchema.safeParse({ sort: "name" }).success).toBe(
			false
		);
	});

	test("the ledger filters by a real SteamID64 and a ledger kind", () => {
		expect(
			legendLedgerQuerySchema.parse({
				kind: "heal",
				steamId: "76561198000000001",
			})
		).toMatchObject({ kind: "heal", limit: 50, steamId: "76561198000000001" });
		expect(legendLedgerQuerySchema.safeParse({ kind: "hit" }).success).toBe(
			false
		);
		expect(legendLedgerQuerySchema.safeParse({ steamId: "123" }).success).toBe(
			false
		);
	});

	test("player stats take a slot of the seven", () => {
		expect(legendPlayerStatsQuerySchema.parse({ slot: "7" })).toEqual({
			slot: 7,
		});
		expect(legendPlayerStatsQuerySchema.safeParse({ slot: "8" }).success).toBe(
			false
		);
	});
});
