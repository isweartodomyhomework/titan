// Legend loot (#863), the pure part: the table of each legend, who gets a
// share, how lucky each player is, the roll and the daily cap. No database
// and no global RNG: every roll takes a seeded generator, so a stored seed
// replays the exact roll (a retried transaction, an audit) and the tests can
// pin results. services/legends/loot-grant.ts and loot-life.ts do the writes.
//
// Fair to both teams: only the damage on the legend counts, never the team.
import { createHash } from "node:crypto";

import type { LegendLootKind } from "@hype/contracts/legends-loot";

/** A random number in [0, 1). */
export type Rng = () => number;

/** 2^48: six bytes of a hash make one number in [0, 1). */
const SPAN = 2 ** 48;

/**
 * A generator seeded from a string: number n is the first six bytes of
 * SHA-256("<seed>:<n>"), so the same seed always gives the same numbers.
 */
export function seededRng(seed: string): Rng {
	let n = 0;
	return () => {
		const digest = createHash("sha256").update(`${seed}:${n}`).digest();
		n += 1;
		return digest.readUIntBE(0, 6) / SPAN;
	};
}

/** Crates by rarity: the chests of Stack of Chests (legacy ids). */
export const LOOT_CRATES = {
	Epic: 2517,
	Legendary: 2518,
	Rare: 2516,
	Uncommon: 2515,
} as const;
export type CrateQuality = keyof typeof LOOT_CRATES;

/**
 * One row of a table. `tier` 0 is currency, 4 the rarest: luck and the
 * legend's slot raise the weight of higher tiers only.
 */
export interface LootRow {
	kind: LegendLootKind;
	/** Currency only: inclusive range (credits in cents, gems). */
	max?: number;
	min?: number;
	/** Item and crate rarity. */
	quality?: string;
	tier: number;
	weight: number;
}

/** The table of legend I; weights sum to 1000 (per mille at luck 0). */
export const BASE_LOOT_TABLE: readonly LootRow[] = [
	{ kind: "credits", max: 500, min: 100, tier: 0, weight: 300 },
	{ kind: "gems", max: 120, min: 30, tier: 0, weight: 220 },
	{ kind: "card", tier: 1, weight: 170 },
	{ kind: "crate", quality: "Uncommon", tier: 1, weight: 90 },
	{ kind: "item", quality: "Rare", tier: 2, weight: 70 },
	{ kind: "crate", quality: "Rare", tier: 2, weight: 50 },
	{ kind: "item", quality: "Epic", tier: 3, weight: 45 },
	{ kind: "crate", quality: "Epic", tier: 3, weight: 25 },
	{ kind: "item", quality: "Legendary", tier: 4, weight: 20 },
	{ kind: "crate", quality: "Legendary", tier: 4, weight: 10 },
];

/** Each later legend: rarer rows +5% per tier, currency +25%. */
const SLOT_TIER_BONUS = 0.05;
const SLOT_CURRENCY_BONUS = 0.25;
/** Luck 1 (the top hitter) makes each tier half again as likely per tier. */
const LUCK_TIER_BONUS = 0.5;

/** Currency multiplier of a legend (I = 1, VII = 2.5). */
export const slotCurrency = (slot: number): number =>
	1 + (Math.max(1, slot) - 1) * SLOT_CURRENCY_BONUS;

/** The table of the legend in `slot` (1-7): later legends drop rarer loot. */
export function legendLootTable(slot: number): LootRow[] {
	const step = Math.max(1, slot) - 1;
	const money = slotCurrency(slot);
	return BASE_LOOT_TABLE.map((row) => ({
		...row,
		...(row.min === undefined || row.max === undefined
			? {}
			: { max: Math.round(row.max * money), min: Math.round(row.min * money) }),
		weight: row.weight * (1 + step * SLOT_TIER_BONUS * row.tier),
	}));
}

/** Weights after luck (0..1): only the rarer tiers grow. */
export const luckyWeight = (row: LootRow, luck: number): number =>
	row.weight * (1 + luck * LUCK_TIER_BONUS * row.tier);

/**
 * Luck of a damage rank among `count` paid players: the top hitter 1, the
 * top 3 0.75, the top 10 0.5, the top tenth 0.25, everyone else 0.
 */
export function luckOf(rank: number, count: number): number {
	if (rank <= 1) {
		return 1;
	}
	if (rank <= 3) {
		return 0.75;
	}
	if (rank <= 10) {
		return 0.5;
	}
	return rank <= Math.ceil(count / 10) ? 0.25 : 0;
}

export interface Hitter {
	damage: number;
	steamId: string;
}

export interface Share extends Hitter {
	luck: number;
	rank: number;
}

/**
 * Who gets a share: everyone with at least `floor` damage, ranked by damage
 * (ties by SteamID64, so the order never depends on the database), each with
 * their luck. One row per player: a repeated SteamID keeps its largest hit.
 */
export function lootShares(hitters: readonly Hitter[], floor: number): Share[] {
	const best = new Map<string, number>();
	for (const h of hitters) {
		if (h.damage >= floor && h.damage > (best.get(h.steamId) ?? 0)) {
			best.set(h.steamId, h.damage);
		}
	}
	const ranked = [...best]
		.map(([steamId, damage]) => ({ damage, steamId }))
		.sort((a, b) =>
			b.damage === a.damage
				? a.steamId.localeCompare(b.steamId)
				: b.damage - a.damage
		);
	return ranked.map((h, i) => ({
		...h,
		luck: luckOf(i + 1, ranked.length),
		rank: i + 1,
	}));
}

/** One row of `table`, weighted by luck. */
export function pickRow(
	table: readonly LootRow[],
	luck: number,
	rng: Rng
): LootRow {
	const weights = table.map((row) => luckyWeight(row, luck));
	const total = weights.reduce((sum, w) => sum + w, 0);
	let roll = rng() * total;
	for (const [i, row] of table.entries()) {
		roll -= weights[i] ?? 0;
		if (roll < 0) {
			return row;
		}
	}
	return table.at(-1) as LootRow;
}

/** A rolled drop before the catalogue names it. */
export interface RolledDrop {
	/** Credits in cents, gems; absent for items. */
	amount?: number;
	kind: LegendLootKind;
	quality?: string;
	/** Card drops: the legend (1-7) whose own Series 3 card it is (#903). */
	slot?: number;
	tier: number;
}

/** A card drop names its legend, so it can be that legend's own card. */
const withSlot = (drop: RolledDrop, slot: number): RolledDrop =>
	drop.kind === "card" ? { ...drop, slot } : drop;

function rolledOf(row: LootRow, rng: Rng): RolledDrop {
	if (row.min === undefined || row.max === undefined) {
		return {
			kind: row.kind,
			tier: row.tier,
			...(row.quality ? { quality: row.quality } : {}),
		};
	}
	const span = row.max - row.min + 1;
	return {
		amount: row.min + Math.floor(rng() * span),
		kind: row.kind,
		tier: row.tier,
	};
}

/** Credits (cents) everyone paid at a defeat gets for sure: 2.00 on legend I, double for the top hitter. */
export const DEFEAT_SHARE_CENTS = 200;

export const defeatShareCents = (slot: number, luck: number): number =>
	Math.round(DEFEAT_SHARE_CENTS * slotCurrency(slot) * (1 + luck));

/** A beaten legend: the sure credits share, then one roll of the table. */
export function rollDefeat(slot: number, luck: number, rng: Rng): RolledDrop[] {
	return [
		{ amount: defeatShareCents(slot, luck), kind: "credits", tier: 0 },
		withSlot(rolledOf(pickRow(legendLootTable(slot), luck, rng), rng), slot),
	];
}

/** Robot drops are a smaller event than a defeat: half the luck. */
export const LIFE_LUCK = 0.5;

/** A killed robot: one roll of the table. */
export function rollLife(slot: number, luck: number, rng: Rng): RolledDrop[] {
	return [
		withSlot(
			rolledOf(pickRow(legendLootTable(slot), luck * LIFE_LUCK, rng), rng),
			slot
		),
	];
}

/**
 * The cap key of the next robot drop of one player on one legend and day, or
 * null when `used` already reached the cap. A unique index on the key makes
 * two drops racing for the last slot impossible.
 */
export const nextCapKey = (
	day: string,
	used: number,
	cap: number
): string | null => (used < cap ? `${day}#${used + 1}` : null);

/** Chance (0..1) of each row for a given luck: the odds the site shows. */
export function lootOdds(
	slot: number,
	luck: number
): { chance: number; row: LootRow }[] {
	const table = legendLootTable(slot);
	const weights = table.map((row) => luckyWeight(row, luck));
	const total = weights.reduce((sum, w) => sum + w, 0);
	return table.map((row, i) => ({ chance: (weights[i] ?? 0) / total, row }));
}
