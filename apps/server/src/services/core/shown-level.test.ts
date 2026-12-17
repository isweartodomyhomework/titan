import { describe, expect, test } from "bun:test";

import { careerXpOf } from "./career-xp";
import { calculateLevel, xpForLevel } from "./level";
import { careerLevel, levelTag, shownLevel, shownXp } from "./shown-level";

describe("the level people see", () => {
	test("without a rebirth it is the level of all XP, with no mark", () => {
		expect(shownXp({ score: 45_000 })).toBe(45_000);
		expect(levelTag({ score: 45_000 })).toEqual({ level: 26 });
		expect(levelTag({ rebirth: null, score: null })).toEqual({ level: 1 });
		expect(levelTag(null)).toEqual({ level: 1 });
	});

	test("after a rebirth it counts from the XP that was used", () => {
		const profile = {
			rebirth: { count: 1, spentXp: 2_525_000 },
			score: 2_527_500,
		};
		expect(shownLevel(profile)).toEqual({ level: 2, progress: 0.5 });
		expect(levelTag(profile)).toEqual({ level: 2, rebirths: 1 });
		expect(careerLevel(profile)).toEqual({
			level: 2,
			lifetimeLevel: 150,
			rebirths: 1,
		});
	});
});

test("xpForLevel is where a level starts", () => {
	expect(xpForLevel(1)).toBe(0);
	for (const level of [2, 24, 25, 26, 150, 1200]) {
		expect(calculateLevel(xpForLevel(level))).toBe(level);
		expect(calculateLevel(xpForLevel(level) - 1)).toBe(level - 1);
	}
	expect(xpForLevel(150)).toBe(2_525_000);
	expect(xpForLevel(450)).toBe(8_525_000);
});

test("careerXpOf boosts the new XP, never the remainder", () => {
	expect(careerXpOf(1500, 0)).toEqual({ restMilli: 500, xp: 1 });
	expect(careerXpOf(1000, 1, 600)).toEqual({ restMilli: 100, xp: 2 });
	expect(careerXpOf(1000, 60)).toEqual({ restMilli: 0, xp: 3 });
});
