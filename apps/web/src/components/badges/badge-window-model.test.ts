import { describe, expect, test } from "bun:test";

import {
	badgeEarned,
	badgePlace,
	badgeSteps,
	nextWords,
	rebirthTerms,
	stepRange,
} from "@/components/badges/badge-window-model";
import {
	careerRank,
	careerRankName,
	seasonRank,
} from "@/components/progression/level-badge-model";

describe("career badges", () => {
	const steps = badgeSteps("career");

	test("48 grades and 25 prestige steps, in level order, with no gap", () => {
		expect(steps).toHaveLength(73);
		expect(steps[0]?.from).toBe(1);
		for (const [i, step] of steps.entries()) {
			const next = steps[i + 1];
			if (next) {
				expect(step.to).toBe(next.from - 1);
			} else {
				expect(step.to).toBeNull();
			}
		}
	});

	test("every step draws the badge its levels show", () => {
		for (const step of steps) {
			expect(careerRankName(careerRank(step.from))).toBe(step.name);
			if (step.to !== null) {
				expect(careerRankName(careerRank(step.to))).toBe(step.name);
			}
		}
	});

	test("ranges as the game's tiers have them", () => {
		expect(stepRange("career", steps[0] as never)).toBe("Levels 1 to 25");
		const tier2 = steps.find((s) => s.key === "career:0:2");
		expect(tier2?.from).toBe(151);
		expect(steps.at(-1)?.name).toBe("Diamond ★★★★★");
		expect(stepRange("career", steps.at(-1) as never)).toBe(
			"Level 3601 and up"
		);
	});

	test("the place: current, next and how far", () => {
		const place = badgePlace("career", 812);
		expect(steps[place.current]?.name).toBe("Mercenary VI");
		expect(steps[place.next]?.from).toBe(826);
		expect(place.toNext).toBe(14);
		expect(nextWords("career", place)).toBe("14 levels to Commando VI.");
		expect(badgeEarned(place, place.current)).toBe(true);
		expect(badgeEarned(place, place.next)).toBe(false);
	});

	test("the top step has no next", () => {
		const place = badgePlace("career", 9000);
		expect(place.current).toBe(steps.length - 1);
		expect(place.next).toBe(-1);
		expect(nextWords("career", place)).toContain("top badge");
	});
});

describe("season badges", () => {
	const steps = badgeSteps("season");

	test("the rims, then a star every 50 levels", () => {
		expect(steps.map((s) => s.from)).toEqual([
			1, 5, 15, 30, 50, 100, 150, 200, 250, 300,
		]);
		for (const step of steps) {
			const { rim, stars } = seasonRank(step.from);
			expect(step.key).toBe(`season:${rim}:${stars}`);
			if (step.to !== null) {
				expect(seasonRank(step.to)).toEqual({ rim, stars });
			}
		}
		expect(stepRange("season", steps[1] as never)).toBe("Levels 5 to 14");
	});

	test("one level from the next rim", () => {
		const place = badgePlace("season", 29);
		expect(steps[place.current]?.name).toBe("Silver rim");
		expect(nextWords("season", place)).toBe("1 level to Gold rim.");
	});
});

describe("rebirth badges", () => {
	const steps = badgeSteps("rebirth");

	test("the badges at 1, 2, 3, 4, 5, 10, 25 and 50 rebirths", () => {
		expect(steps.map((s) => s.from)).toEqual([1, 2, 3, 4, 5, 10, 25, 50]);
	});

	test("what each one needs and gives", () => {
		expect(rebirthTerms(1)).toEqual({ boost: 1.5, level: 150 });
		expect(rebirthTerms(10)).toEqual({ boost: 3, level: 450 });
	});

	test("no rebirth yet: nothing earned, the first is next", () => {
		const place = badgePlace("rebirth", 0);
		expect(place.current).toBe(-1);
		expect(place.next).toBe(0);
		expect(badgeEarned(place, 0)).toBe(false);
		expect(nextWords("rebirth", place)).toBe(
			"1 more rebirth for the 1 rebirth badge."
		);
	});

	test("7 rebirths: the 5 badge is held, 10 is 3 away", () => {
		const place = badgePlace("rebirth", 7);
		expect(steps[place.current]?.from).toBe(5);
		expect(place.toNext).toBe(3);
	});
});
