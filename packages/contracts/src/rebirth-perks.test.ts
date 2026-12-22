import { describe, expect, test } from "bun:test";

import {
	nextRebirthMilestone,
	perkChestRarity,
	REBIRTH_MILESTONES,
	rebirthCents,
	rebirthCreditBonus,
	rebirthMilestoneText,
	rebirthPerks,
} from "./rebirth-perks";

describe("rebirth perks", () => {
	test("nothing below R5, then 1% a rebirth up to 20%", () => {
		const at = [0, 4, 5, 6, 24, 29, 100].map((n) => rebirthPerks(n));
		expect(at.map((p) => p.creditPct)).toEqual([0, 0, 1, 2, 20, 20, 20]);
		expect(at.map((p) => p.chestLuckPct)).toEqual([0, 0, 1, 2, 20, 20, 20]);
	});

	test("milestones stack: the best floor of each kind counts", () => {
		expect(rebirthPerks(9)).toMatchObject({
			chestFloor: "Common",
			levelUpMinCents: 100,
			milestones: [],
		});
		expect(rebirthPerks(29)).toMatchObject({
			chestFloor: "Rare",
			levelUpMinCents: 1000,
			milestones: [10, 15, 20, 25],
		});
		expect(rebirthPerks(50)).toMatchObject({
			chestFloor: "Epic",
			levelUpMinCents: 2000,
			milestones: REBIRTH_MILESTONES.map((m) => m.at),
		});
	});

	test("a stored count that is not a number reads as no rebirth", () => {
		for (const none of [undefined, null, -3, Number.NaN]) {
			expect(rebirthPerks(none)).toEqual(rebirthPerks(0));
		}
	});

	test("the credit bonus only raises credits the game pays out", () => {
		expect(rebirthCreditBonus(2550, 29, "levelUp")).toBe(510);
		expect(rebirthCreditBonus(1000, 7, "challenges.quick.win")).toBe(30);
		expect(rebirthCreditBonus(2550, 4, "levelUp")).toBe(0);
		expect(rebirthCreditBonus(5000, 29, "contracts.turnIn")).toBe(0);
		expect(rebirthCreditBonus(5000, 29, "sell")).toBe(0);
		expect(rebirthCents(2550, 29, "levelUp")).toBe(3060);
	});

	test("chests: floor first, then one rarity up under the luck", () => {
		const perks = { chestFloor: "Rare" as const, chestLuckPct: 20 };
		expect(perkChestRarity("Common", perks, 99)).toBe("Rare");
		expect(perkChestRarity("Common", perks, 19)).toBe("Epic");
		expect(perkChestRarity("Epic", perks, 99)).toBe("Epic");
		expect(perkChestRarity("Legendary", perks, 0)).toBe("Legendary");
		const none = { chestFloor: "Common" as const, chestLuckPct: 0 };
		expect(perkChestRarity("Uncommon", none, 0)).toBe("Uncommon");
	});

	test("the next milestone and its words", () => {
		expect(nextRebirthMilestone(0)?.at).toBe(10);
		expect(nextRebirthMilestone(29)?.at).toBe(30);
		expect(nextRebirthMilestone(50)).toBeNull();
		const credits = { at: 25, kind: "levelUpCredits", minCents: 1000 } as const;
		const chests = { at: 20, kind: "chestFloor", rarity: "Rare" } as const;
		expect(rebirthMilestoneText(credits)).toBe(
			"Level-up credits start at $10.00 instead of $1.00"
		);
		expect(rebirthMilestoneText(chests)).toBe(
			"Level-up chests are at least Rare"
		);
	});
});
