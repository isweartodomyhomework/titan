import { describe, expect, test } from "bun:test";

import {
	adminBadgeForXp,
	adminLevelForXp,
	adminRankForLevel,
	adminXpAfterDiminishing,
	adminXpForLevel,
} from "./admin-xp";

describe("admin XP levels", () => {
	test("level L starts at 50·L·(L−1)", () => {
		expect(adminXpForLevel(1)).toBe(0);
		expect(adminXpForLevel(2)).toBe(100);
		expect(adminXpForLevel(5)).toBe(1000);
		expect(adminXpForLevel(10)).toBe(4500);
		expect(adminXpForLevel(20)).toBe(19_000);
	});

	test("level for XP is exact at and around every boundary", () => {
		expect(adminLevelForXp(-50)).toBe(1);
		expect(adminLevelForXp(0)).toBe(1);
		for (let level = 1; level <= 60; level += 1) {
			const start = adminXpForLevel(level);
			expect(adminLevelForXp(start)).toBe(level);
			if (level > 1) {
				expect(adminLevelForXp(start - 1)).toBe(level - 1);
			}
		}
	});

	test("ranks follow the level bands", () => {
		expect(adminRankForLevel(1)).toBe("recruit");
		expect(adminRankForLevel(4)).toBe("recruit");
		expect(adminRankForLevel(5)).toBe("warden");
		expect(adminRankForLevel(10)).toBe("sentinel");
		expect(adminRankForLevel(15)).toBe("marshal");
		expect(adminRankForLevel(20)).toBe("overseer");
		expect(adminRankForLevel(29)).toBe("overseer");
		expect(adminRankForLevel(30)).toBe("paragon");
	});

	test("the badge shows the level to staff only", () => {
		expect(adminBadgeForXp(4500, { viewerIsStaff: false })).toEqual({
			rank: "sentinel",
			rankName: "Sentinel",
		});
		expect(adminBadgeForXp(4500, { viewerIsStaff: true })).toEqual({
			level: 10,
			rank: "sentinel",
			rankName: "Sentinel",
		});
	});
});

describe("diminishing returns", () => {
	test("1-10 full, 11-20 half, then a quarter", () => {
		expect(adminXpAfterDiminishing(20, 1)).toBe(20);
		expect(adminXpAfterDiminishing(20, 10)).toBe(20);
		expect(adminXpAfterDiminishing(20, 11)).toBe(10);
		expect(adminXpAfterDiminishing(20, 20)).toBe(10);
		expect(adminXpAfterDiminishing(20, 21)).toBe(5);
	});

	test("small bases still pay 1", () => {
		expect(adminXpAfterDiminishing(4, 30)).toBe(1);
		expect(adminXpAfterDiminishing(0, 1)).toBe(0);
	});
});
