import { describe, expect, test } from "bun:test";

import {
	placeText,
	SEASON_REWARD_GEM_BUDGET,
	SEASON_REWARD_TIERS,
	SEASON_REWARD_TOP,
	seasonRewardText,
	seasonRewardTier,
} from "./season-rewards";

/** Gems valued at $0.30 (the shop rate), XP and chests at a rough $ value. */
const CHEST_VALUE = { epic: 40, legendary: 100, rare: 15, uncommon: 5 };
const worthOf = (rank: number) => {
	const t = seasonRewardTier(rank);
	return t
		? t.gems * 0.3 +
				t.creditsCents / 100 +
				t.xp / 1000 +
				CHEST_VALUE[t.chests.tier] * t.chests.count
		: 0;
};

describe("season reward tiers", () => {
	test("every place from 1 to 100 is in exactly one tier, in order", () => {
		let next = 1;
		for (const tier of SEASON_REWARD_TIERS) {
			expect(tier.from).toBe(next);
			expect(tier.to).toBeGreaterThanOrEqual(tier.from);
			next = tier.to + 1;
		}
		expect(next - 1).toBe(SEASON_REWARD_TOP);
		for (let rank = 1; rank <= SEASON_REWARD_TOP; rank += 1) {
			expect(seasonRewardTier(rank)).not.toBeNull();
		}
	});

	test("no tier outside the top 100 or for a place that is not a whole number", () => {
		for (const rank of [0, -1, 101, 1000, 1.5, Number.NaN]) {
			expect(seasonRewardTier(rank)).toBeNull();
		}
	});

	test("a better place never earns less", () => {
		for (let rank = 2; rank <= SEASON_REWARD_TOP; rank += 1) {
			expect(worthOf(rank - 1)).toBeGreaterThanOrEqual(worthOf(rank));
		}
	});

	test("reward and place texts", () => {
		expect(seasonRewardText(SEASON_REWARD_TIERS[0] as never)).toBe(
			"10,000 gems and 5 Legendary chests"
		);
		expect(seasonRewardText(seasonRewardTier(11) as never)).toBe(
			"$300, 50,000 XP and 2 Epic chests"
		);
		expect(
			seasonRewardText({
				chests: { count: 1, tier: "epic" },
				creditsCents: 30_000,
				gems: 0,
			})
		).toBe("$300 and 1 Epic chest");
		expect(placeText(37)).toBe("#37");
	});

	test("the gem total of a full top 100 stays within the season gem budget", () => {
		let gems = 0;
		for (const t of SEASON_REWARD_TIERS) {
			gems += t.gems * (t.to - t.from + 1);
		}
		expect(gems).toBe(34_000);
		expect(gems).toBeLessThanOrEqual(SEASON_REWARD_GEM_BUDGET);
	});

	test("XP is only paid outside the top 10, gems only inside it", () => {
		for (const t of SEASON_REWARD_TIERS) {
			expect(t.to <= 10 ? t.xp : t.gems).toBe(0);
		}
	});
});
