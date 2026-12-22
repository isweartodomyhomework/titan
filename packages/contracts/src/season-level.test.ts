import { describe, expect, test } from "bun:test";

import { hasPastSeason, seasonLevelShown } from "./season-level";

describe("seasonLevelShown (#1323)", () => {
	test("no past season: the season level only repeats the career level", () => {
		expect(seasonLevelShown({ season: 12 })).toBe(false);
		expect(seasonLevelShown({ pastSeason: false, season: 12 })).toBe(false);
	});

	test("with a past season the season level shows", () => {
		expect(seasonLevelShown({ pastSeason: true, season: 12 })).toBe(true);
	});

	test("no season level, nothing to show", () => {
		expect(seasonLevelShown({ pastSeason: true, season: null })).toBe(false);
		expect(seasonLevelShown({ pastSeason: true, season: 0 })).toBe(false);
	});
});

describe("hasPastSeason", () => {
	test("only a season before the running one, with XP, counts", () => {
		expect(hasPastSeason([{ season: 1, xp: 500 }], 1)).toBe(false);
		expect(hasPastSeason([{ season: 1, xp: 0 }], 2)).toBe(false);
		expect(hasPastSeason([{ season: 1, xp: 500 }], 2)).toBe(true);
	});

	test("with no season running, every season with XP is past", () => {
		expect(hasPastSeason([{ season: 3, xp: 1 }], null)).toBe(true);
		expect(hasPastSeason([], null)).toBe(false);
	});
});
