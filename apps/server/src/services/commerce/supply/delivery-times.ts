// Supply Store delivery times and gem prices. Pure (no database), so the
// rules are tested on their own (delivery-times.test.ts).
//
// Nothing arrives at once: every offer takes at least a day, and rarer goods
// take longer. Staff tune the days in the rotation settings:
//
// - always-in-stock offers: 1 day;
// - daily deals: 1 day, 2 for Legendary and rarer (SUPPLY_DEAL_HIGH_TIER);
// - daily drop: per rarity (3 days up to Epic, 4 Legendary, 5 Mythic, 7 for
//   Holy and rarer by default);
// - a bundle takes the time of its slowest item.
//
// Drop rarities with a gem floor sell for gems: the credit price at the
// site's rate (SELL_GEM_CREDIT_CENTS), rounded up to a clean number, never
// below the floor.
import {
	SUPPLY_DEAL_HIGH_TIER,
	SUPPLY_DROP_QUALITIES,
	type SupplyDealSettings,
	type SupplyDropQuality,
	type SupplyDropSettings,
} from "@hype/contracts/supply-drop";
import {
	SUPPLY_MAX_DELIVERY_HOURS,
	SUPPLY_MAX_PRICE,
	SUPPLY_MIN_DELIVERY_HOURS,
	type SupplyCurrency,
} from "@hype/contracts/supply-limits";

import { SELL_GEM_CREDIT_CENTS } from "../constants";

const HOURS_PER_DAY = 24;
/** Days of an always-in-stock offer (and of anything the shop sells). */
export const STOCK_DELIVERY_DAYS = SUPPLY_MIN_DELIVERY_HOURS / HOURS_PER_DAY;

const DROP_QUALITIES: ReadonlySet<string> = new Set(SUPPLY_DROP_QUALITIES);
const DEAL_HIGH_TIER: ReadonlySet<string> = new Set(SUPPLY_DEAL_HIGH_TIER);

/** Days → hours, between the shortest and the longest delivery time. */
export function deliveryHoursOf(days: number): number {
	return Math.min(
		SUPPLY_MAX_DELIVERY_HOURS,
		Math.max(SUPPLY_MIN_DELIVERY_HOURS, Math.round(days * HOURS_PER_DAY))
	);
}

/** Hours an order of the offer takes: never below a day, whatever is stored. */
export const orderDeliveryHours = (hours: number): number =>
	Math.max(SUPPLY_MIN_DELIVERY_HOURS, hours);

/** Days of a daily drop pick of `quality`. */
export function dropDeliveryDays(
	quality: string,
	rarities: SupplyDropSettings["rarities"]
): number {
	return DROP_QUALITIES.has(quality)
		? rarities[quality as SupplyDropQuality].deliveryDays
		: STOCK_DELIVERY_DAYS;
}

/** Days of a daily deal of `quality`. */
export function dealDeliveryDays(
	quality: string,
	deals: Pick<SupplyDealSettings, "deliveryDays" | "highTierDeliveryDays">
): number {
	return DEAL_HIGH_TIER.has(quality)
		? deals.highTierDeliveryDays
		: deals.deliveryDays;
}

/** One item of a staff offer: its rarity and whether players can buy it. */
export interface BundleItem {
	/** Sold in the shop (or a gift card, Titan+ pass, EXP pack). */
	buyable: boolean;
	quality: string;
}

/**
 * Days of one item of a staff offer: 1 for anything players can buy, else
 * the daily drop's days of its rarity (a rare item takes as long as it
 * would in the drop).
 */
export const bundleItemDays = (
	item: BundleItem,
	rarities: SupplyDropSettings["rarities"]
): number =>
	item.buyable ? STOCK_DELIVERY_DAYS : dropDeliveryDays(item.quality, rarities);

/** The shortest delivery time of an offer: the time of its slowest item. */
export function bundleDeliveryHours(
	items: readonly BundleItem[],
	rarities: SupplyDropSettings["rarities"]
): number {
	const days = items.map((item) => bundleItemDays(item, rarities));
	return deliveryHoursOf(Math.max(STOCK_DELIVERY_DAYS, ...days));
}

/**
 * Round a gem amount up to a clean number: whole gems below 100, else two
 * significant figures (167 → 170, 8334 → 8400, 16,667 → 17,000).
 */
export function cleanGems(gems: number): number {
	const whole = Math.max(1, Math.ceil(gems));
	const digits = String(whole).length;
	if (digits <= 2) {
		return whole;
	}
	const step = 10 ** (digits - 2);
	return Math.ceil(whole / step) * step;
}

/**
 * The gem price of a credit price: at the site's rate (1 gem = 30 credit
 * cents), rounded up to a clean number, never below `gemFloor`.
 */
export function gemPrice(
	creditCents: number,
	gemFloor: number,
	centsPerGem = SELL_GEM_CREDIT_CENTS
): number {
	return Math.min(
		SUPPLY_MAX_PRICE,
		Math.max(gemFloor, cleanGems(creditCents / centsPerGem))
	);
}

/** A drop pick's price in the currency of its rarity. */
export function dropSalePrice(
	creditCents: number,
	rarity: Pick<SupplyDropSettings["rarities"]["Rare"], "gemFloor">
): { currency: SupplyCurrency; price: number } {
	return rarity.gemFloor === null
		? { currency: "credits", price: creditCents }
		: { currency: "gems", price: gemPrice(creditCents, rarity.gemFloor) };
}
