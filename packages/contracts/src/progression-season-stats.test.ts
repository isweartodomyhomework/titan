import { describe, expect, test } from "bun:test";

import {
	isSeasonBoardStat,
	SEASON_BOARD_STATS,
	SEASON_STAT_GROUPS,
	SEASON_STAT_KEYS,
	SEASON_STATS,
	seasonBoardLabel,
	seasonStatDef,
	seasonStatsOf,
} from "./progression-season-stats";

describe("season stat catalogue", () => {
	test("one entry per key, in the key order, each in a known group", () => {
		expect(SEASON_STATS.map((s) => s.id)).toEqual([...SEASON_STAT_KEYS]);
		const groups = new Set<string>(SEASON_STAT_GROUPS.map((g) => g.id));
		for (const stat of SEASON_STATS) {
			expect(groups.has(stat.group)).toBe(true);
			expect(stat.label).not.toBe("");
			expect(stat.unit).not.toBe("");
		}
	});

	test("every group has at least one stat", () => {
		for (const group of SEASON_STAT_GROUPS) {
			expect(SEASON_STATS.some((s) => s.group === group.id)).toBe(true);
		}
	});

	test("season XP is the first board, then every stat", () => {
		expect(SEASON_BOARD_STATS[0]).toBe("xp");
		expect(SEASON_BOARD_STATS).toHaveLength(SEASON_STAT_KEYS.length + 1);
	});

	test("time played is kept in seconds and shown in hours", () => {
		expect(seasonStatDef("timePlayed")).toMatchObject({
			scale: 3600,
			unit: "hours",
		});
		expect(seasonStatDef("kills").scale).toBeUndefined();
	});

	test("board names", () => {
		expect(seasonBoardLabel("xp")).toBe("Season XP");
		expect(seasonBoardLabel("healing")).toBe("Healing given");
		expect(seasonBoardLabel("uberchargesDeployed")).toBe(
			"ÜberCharges deployed"
		);
	});

	test("only catalogue keys are boards", () => {
		expect(isSeasonBoardStat("xp")).toBe(true);
		expect(isSeasonBoardStat("damageTaken")).toBe(true);
		expect(isSeasonBoardStat("robotAssists")).toBe(false);
		expect(isSeasonBoardStat("__proto__")).toBe(false);
		expect(isSeasonBoardStat(7)).toBe(false);
	});
});

describe("seasonStatsOf", () => {
	test("fills every missing key with 0", () => {
		const stats = seasonStatsOf({ kills: 4, timePlayed: 7200 });
		expect(Object.keys(stats)).toEqual([...SEASON_STAT_KEYS]);
		expect(stats.kills).toBe(4);
		expect(stats.timePlayed).toBe(7200);
		expect(stats.deaths).toBe(0);
	});

	test("rows written before the stats existed read as all zero", () => {
		for (const raw of [undefined, null, "x", 3]) {
			const stats = seasonStatsOf(raw);
			expect(Object.values(stats).every((v) => v === 0)).toBe(true);
		}
	});

	test("drops values that are not finite numbers and keys outside the catalogue", () => {
		const stats = seasonStatsOf({
			damage: Number.NaN,
			healing: "12",
			robotAssists: 9,
		});
		expect(stats.damage).toBe(0);
		expect(stats.healing).toBe(0);
		expect("robotAssists" in stats).toBe(false);
	});
});
