// Supply Store daily rotation: which items go on sale today (drop and deals),
// at what price and with how many units. Pure (no database, no clock,
// randomness passed in), so the rules are tested on their own.
import {
	SUPPLY_DROP_LIMITS,
	type SupplyDealSettings,
	type SupplyDropSettings,
} from "@hype/contracts/supply-drop";

import { type RandomInt, rollDiscount } from "../daily-sales-pick";

export interface DropCandidate {
	id: string;
	/** null = it cannot be priced, so it is never picked. */
	price: number | null;
	/** Chance relative to the other candidates; 0 = never picked. */
	weight: number;
}

export interface DropChoice {
	/** Pinned items that can be priced, then the random picks. */
	ids: string[];
	/** How many the day asked for (between the smallest and largest drop). */
	target: number;
}

/** How many items today's drop holds: uniform in [minCount, maxCount]. */
export function rollCount(
	settings: Pick<SupplyDropSettings, "maxCount" | "minCount">,
	random: RandomInt
): number {
	const span = Math.max(0, settings.maxCount - settings.minCount);
	return settings.minCount + random(span + 1);
}

/** One index of `weights` (all > 0), chosen in proportion to its weight. */
function weightedIndex(weights: readonly number[], random: RandomInt): number {
	const total = weights.reduce((sum, w) => sum + w, 0);
	let roll = random(total);
	for (const [index, weight] of weights.entries()) {
		roll -= weight;
		if (roll < 0) {
			return index;
		}
	}
	return weights.length - 1;
}

/**
 * Pick today's items.
 *
 * - Pins come first (in staff order) when they can be priced; they may repeat
 *   a recent drop, because staff asked for them.
 * - Skipped items, items in a drop of the last days (`recent`), items with
 *   weight 0 and items without a price are never picked at random.
 * - The rest are drawn without replacement in proportion to their weight, so
 *   rarer items (lower rarity weight) are less common.
 * - When the pool runs short the drop is smaller; it never repeats an item.
 */
export function pickDrop(
	candidates: readonly DropCandidate[],
	options: {
		count: number;
		pins?: readonly string[];
		recent?: ReadonlySet<string>;
		skips?: ReadonlySet<string>;
	},
	random: RandomInt
): DropChoice {
	const { count } = options;
	const skips = options.skips ?? new Set<string>();
	const recent = options.recent ?? new Set<string>();
	const priced = new Map(
		candidates.filter((c) => c.price !== null).map((c) => [c.id, c])
	);
	const ids: string[] = [];
	for (const id of options.pins ?? []) {
		if (ids.length < count && priced.has(id) && !ids.includes(id)) {
			ids.push(id);
		}
	}
	const pool = [...priced.values()].filter(
		(c) =>
			c.weight > 0 &&
			!skips.has(c.id) &&
			!recent.has(c.id) &&
			!ids.includes(c.id)
	);
	while (ids.length < count && pool.length > 0) {
		const index = weightedIndex(
			pool.map((c) => Math.round(c.weight)),
			random
		);
		const [chosen] = pool.splice(index, 1);
		if (chosen) {
			ids.push(chosen.id);
		}
	}
	return { ids, target: count };
}

/** Round a price up to the next whole credit less a cent (1234 → 1299). */
export function nicePrice(cents: number): number {
	return Math.max(99, Math.ceil(cents / 100) * 100 - 1);
}

/**
 * Price of a drop item: its Marketplace median with the markup when it has
 * one, never below the floor of its rarity, so a drop never undercuts what
 * players sell it for.
 */
export function dropPrice(
	floorPrice: number,
	marketValue: number | null,
	markupPercent: number
): number {
	const market =
		marketValue && marketValue > 0
			? nicePrice((marketValue * markupPercent) / 100)
			: 0;
	return Math.max(floorPrice, market);
}

/* ---------------------------------- deals --------------------------------- */

export interface DealCandidate {
	id: string;
	/** Shop price, cents (> 0). */
	price: number;
}

export interface DealPick {
	/** The shop price, struck through. */
	compareAtPrice: number;
	/** Whole percent off. */
	discount: number;
	id: string;
	price: number;
	stock: number;
}

type DealSettings = Pick<
	SupplyDealSettings,
	| "maxCount"
	| "maxDiscount"
	| "maxStock"
	| "minCount"
	| "minDiscount"
	| "minStock"
	| "topPercent"
>;

/** Priciest first; equal prices by id, so the tier does not shift at random. */
const byPriceDesc = (a: DealCandidate, b: DealCandidate) =>
	b.price - a.price || a.id.localeCompare(b.id);

/**
 * The deals tier: the priciest `topPercent` of the eligible shop items (at
 * least one when there are any), priciest first.
 */
export function dealTier(
	candidates: readonly DealCandidate[],
	topPercent: number
): DealCandidate[] {
	const size = Math.ceil((candidates.length * topPercent) / 100);
	return [...candidates].sort(byPriceDesc).slice(0, size);
}

/** Every deal discount staff allow, ascending: multiples of 5 in [min, max]. */
export function dealDiscountSteps(
	settings: Pick<DealSettings, "maxDiscount" | "minDiscount">
): number[] {
	const { step } = SUPPLY_DROP_LIMITS.discount;
	const steps: number[] = [];
	for (let d = settings.minDiscount; d <= settings.maxDiscount; d += step) {
		steps.push(d);
	}
	return steps;
}

/** The deal price: the shop price less the discount, to the cent, at least 1. */
export const dealPrice = (price: number, discount: number): number =>
	Math.max(1, Math.round((price * (100 - discount)) / 100));

/**
 * Units of a deal by its place in the tier (0 = priciest): `minStock` for the
 * priciest, rising evenly to `maxStock` for the cheapest, in steps of 5.
 */
export function dealStock(
	rank: number,
	tierSize: number,
	settings: Pick<DealSettings, "maxStock" | "minStock">
): number {
	const { maxStock, minStock } = settings;
	const share = tierSize > 1 ? Math.min(1, rank / (tierSize - 1)) : 0;
	const raw = minStock + (maxStock - minStock) * share;
	return Math.min(maxStock, Math.max(minStock, Math.round(raw / 5) * 5));
}

/**
 * Today's deals.
 *
 * - Pins come first (in staff order); `pinned` holds the pinned items that are
 *   eligible as deals but may sit below the tier (stock as the cheapest).
 * - The rest are drawn evenly from the tier, leaving out skips and items in
 *   a rotation of the last days.
 * - Each gets a discount from the allowed steps: the smallest is the most
 *   common and every step up is rarer (rollDiscount).
 */
export function pickDeals(
	tier: readonly DealCandidate[],
	settings: DealSettings,
	options: {
		pinned?: readonly DealCandidate[];
		recent?: ReadonlySet<string>;
		skips?: ReadonlySet<string>;
	},
	random: RandomInt
): DealPick[] {
	const steps = dealDiscountSteps(settings);
	const pinned = options.pinned ?? [];
	if (steps.length === 0 || tier.length + pinned.length === 0) {
		return [];
	}
	const count = rollCount(settings, random);
	const rank = new Map(tier.map((c, index) => [c.id, index]));
	const byId = new Map(
		[...pinned, ...tier].map((c) => [c.id, c] as [string, DealCandidate])
	);
	const choice = pickDrop(
		[
			...tier.map((c) => ({ id: c.id, price: c.price, weight: 1 })),
			...pinned
				.filter((c) => !rank.has(c.id))
				.map((c) => ({ id: c.id, price: c.price, weight: 0 })),
		],
		{
			count,
			pins: pinned.map((c) => c.id),
			recent: options.recent,
			skips: options.skips,
		},
		random
	);
	return choice.ids.flatMap((id) => {
		const item = byId.get(id);
		if (!item) {
			return [];
		}
		const discount = rollDiscount(steps, random);
		return [
			{
				compareAtPrice: item.price,
				discount,
				id,
				price: dealPrice(item.price, discount),
				stock: dealStock(rank.get(id) ?? tier.length, tier.length, settings),
			},
		];
	});
}

/** Median of a list of prices; null when empty. */
export function medianOf(prices: readonly number[]): number | null {
	if (prices.length === 0) {
		return null;
	}
	const sorted = [...prices].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? (sorted[mid] ?? null)
		: Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}
