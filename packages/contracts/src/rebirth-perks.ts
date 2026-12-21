/**
 * Rebirth perks (#756): what a rebirth gives besides the career XP boost,
 * which stops growing at R4. From R5 every rebirth adds a little to the
 * credits a player earns and to the luck of their level-up chests, up to a
 * cap; R10, R15, R20, R25, R30, R40 and R50 add a bigger perk for good.
 *
 * Everything goes by the rebirth count, so rebirths done before the perks
 * existed count in full. Season XP is never touched. The API applies the
 * perks (game/core/rewards.ts, game/economy/levelup.ts); the site, the docs
 * and the game's !rebirth panel show these same numbers. Import free.
 *
 * The numbers, against level-up income: a level-up pays 1.00 to 50.00
 * credits (25.50 on average) and a chest. From R5 a level needs 20,000 XP,
 * so a daily player levels up about 2 to 5 times a day: about 50 to 130
 * credits. The full credit bonus (+20%) adds about 10 to 25 credits a day,
 * the R25 floor about 4.50 more per level-up.
 */

/** The first rebirth that adds to the perks below. */
export const REBIRTH_PERK_FROM = 5;

/** Level-up credits without perks, in cents, both ends included. */
export const LEVEL_UP_CENTS = { max: 5000, min: 100 } as const;

/** Percent more credits per rebirth from R5, and the cap (reached at R24). */
export const REBIRTH_CREDIT_PCT = { max: 20, step: 1 } as const;

/**
 * Percent chance per rebirth from R5 that a level-up chest comes one rarity
 * higher, and the cap (reached at R24).
 */
export const REBIRTH_CHEST_LUCK_PCT = { max: 20, step: 1 } as const;

/**
 * Grant reasons whose credits the credit bonus raises: credits the game pays
 * out of nothing. Sales, casino wins, trades and player-funded contracts are
 * left alone, so the bonus can't be farmed between players.
 */
export const REBIRTH_CREDIT_REASONS: readonly string[] = [
	"levelUp",
	"challenges.completed",
	"challenges.setCompleted",
	"challenges.quick.win",
];

/** Level-up chest rarities, lowest first (game/economy/levelup.ts). */
export const CHEST_RARITIES = [
	"Common",
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
] as const;
export type ChestRarityName = (typeof CHEST_RARITIES)[number];

/**
 * `chestFloor`: every level-up chest is at least `rarity`.
 * `levelUpCredits`: level-up credits are rolled from `minCents` up.
 */
export type RebirthMilestone =
	| { at: number; kind: "chestFloor"; rarity: ChestRarityName }
	| { at: number; kind: "levelUpCredits"; minCents: number };

/** The bigger perks, kept for good once the rebirth count reaches `at`. */
export const REBIRTH_MILESTONES: readonly RebirthMilestone[] = [
	{ at: 10, kind: "chestFloor", rarity: "Uncommon" },
	{ at: 15, kind: "levelUpCredits", minCents: 500 },
	{ at: 20, kind: "chestFloor", rarity: "Rare" },
	{ at: 25, kind: "levelUpCredits", minCents: 1000 },
	{ at: 30, kind: "levelUpCredits", minCents: 1500 },
	{ at: 40, kind: "chestFloor", rarity: "Epic" },
	{ at: 50, kind: "levelUpCredits", minCents: 2000 },
];

/** What a player's rebirths give them now. */
export interface RebirthPerks {
	/** Lowest rarity of a level-up chest ("Common": no floor). */
	chestFloor: ChestRarityName;
	/** Percent chance a level-up chest comes one rarity higher. */
	chestLuckPct: number;
	/** Percent more credits from level-ups and challenges. */
	creditPct: number;
	/** Lowest level-up credits, in cents. */
	levelUpMinCents: number;
	/** Milestones reached, by their rebirth number. */
	milestones: number[];
}

const whole = (count: number | null | undefined): number =>
	Number.isFinite(count) ? Math.max(0, Math.floor(count as number)) : 0;

/** Rebirths from R5 on: 1 at R5, 0 below it. */
const steps = (count: number): number =>
	Math.max(0, count - REBIRTH_PERK_FROM + 1);

const rarityIndex = (rarity: ChestRarityName): number =>
	CHEST_RARITIES.indexOf(rarity);

/** The perks of a player with `count` rebirths. */
export function rebirthPerks(count: number | null | undefined): RebirthPerks {
	const n = whole(count);
	const reached = REBIRTH_MILESTONES.filter((m) => m.at <= n);
	let chestFloor: ChestRarityName = "Common";
	let levelUpMinCents: number = LEVEL_UP_CENTS.min;
	for (const m of reached) {
		if (m.kind === "levelUpCredits") {
			levelUpMinCents = Math.max(levelUpMinCents, m.minCents);
		} else if (rarityIndex(m.rarity) > rarityIndex(chestFloor)) {
			chestFloor = m.rarity;
		}
	}
	const luck = REBIRTH_CHEST_LUCK_PCT;
	const credit = REBIRTH_CREDIT_PCT;
	return {
		chestFloor,
		chestLuckPct: Math.min(luck.max, steps(n) * luck.step),
		creditPct: Math.min(credit.max, steps(n) * credit.step),
		levelUpMinCents,
		milestones: reached.map((m) => m.at),
	};
}

/** Cents the credit bonus adds to `cents` granted for `reason` (0: none). */
export function rebirthCreditBonus(
	cents: number,
	count: number | null | undefined,
	reason: string
): number {
	if (!(cents > 0 && REBIRTH_CREDIT_REASONS.includes(reason))) {
		return 0;
	}
	return Math.floor((cents * rebirthPerks(count).creditPct) / 100);
}

/** `cents` plus the credit bonus (#756) for `reason`. */
export function rebirthCents(
	cents: number,
	count: number | null | undefined,
	reason: string
): number {
	return cents + rebirthCreditBonus(cents, count, reason);
}

/**
 * The rarity of a level-up chest after the perks: raised to the floor, then
 * one higher when `roll` (0 to 99) is under the luck. Legendary stays.
 */
export function perkChestRarity(
	base: ChestRarityName,
	perks: Pick<RebirthPerks, "chestFloor" | "chestLuckPct">,
	roll: number
): ChestRarityName {
	let index = Math.max(rarityIndex(base), rarityIndex(perks.chestFloor));
	if (roll < perks.chestLuckPct) {
		index = Math.min(CHEST_RARITIES.length - 1, index + 1);
	}
	return CHEST_RARITIES[index] as ChestRarityName;
}

const dollars = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

/** One milestone in words, for the site and the docs. */
export function rebirthMilestoneText(m: RebirthMilestone): string {
	if (m.kind === "chestFloor") {
		return `Level-up chests are at least ${m.rarity}`;
	}
	return `Level-up credits start at ${dollars(m.minCents)} instead of ${dollars(LEVEL_UP_CENTS.min)}`;
}

/** The first milestone still ahead of `count` rebirths, null after the last. */
export const nextRebirthMilestone = (
	count: number | null | undefined
): RebirthMilestone | null =>
	REBIRTH_MILESTONES.find((m) => m.at > whole(count)) ?? null;
