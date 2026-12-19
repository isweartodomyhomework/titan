/**
 * Supply Store limits and enums shared by the server and the clients.
 * No imports: client components read these without pulling zod in.
 */

export const SUPPLY_CURRENCIES = ["credits", "gems"] as const;
export type SupplyCurrency = (typeof SUPPLY_CURRENCIES)[number];

/** Derived from the sale window and the stock, never stored. */
export const SUPPLY_OFFER_STATES = [
	"scheduled",
	"live",
	"sold_out",
	"ended",
] as const;
export type SupplyOfferState = (typeof SUPPLY_OFFER_STATES)[number];

/** Must match the mongoose enum in `@hype/db` (asserted in the server tests). */
export const SUPPLY_ORDER_STATUSES = [
	"queued",
	"delivered",
	"cancelled",
	"refunded",
	"failed",
] as const;
export type SupplyOrderStatus = (typeof SUPPLY_ORDER_STATUSES)[number];

/** Staff offers table order: sale start newest or oldest first, or by title. */
export const SUPPLY_OFFER_SORTS = ["newest", "oldest", "title"] as const;
export type SupplyOfferSort = (typeof SUPPLY_OFFER_SORTS)[number];

/** Staff order queue order: placed newest or oldest first, or delivery due soonest. */
export const SUPPLY_ORDER_SORTS = ["newest", "oldest", "due"] as const;
export type SupplyOrderSort = (typeof SUPPLY_ORDER_SORTS)[number];

/**
 * What the per-player limit counts: orders of the whole sale ("offer"), or
 * orders of one UTC day ("day", for always-in-stock offers).
 */
export const SUPPLY_LIMIT_PERIODS = ["offer", "day"] as const;
export type SupplyLimitPeriod = (typeof SUPPLY_LIMIT_PERIODS)[number];

/** Offers the daily rotation puts up: the rare drop and the shop deals. */
export const SUPPLY_ROTATIONS = ["drop", "deal"] as const;
export type SupplyRotation = (typeof SUPPLY_ROTATIONS)[number];

export const SUPPLY_TITLE_MAX = 80;
export const SUPPLY_PITCH_MAX = 140;
/** Different items in one offer. */
export const SUPPLY_MAX_LINES = 8;
/** Copies of one item in one offer (root). */
export const SUPPLY_MAX_LINE_QUANTITY = 25;
/** Copies of one item in one offer for staff below root. */
export const SUPPLY_NON_ROOT_LINE_QUANTITY = 5;
/** Shortest delivery time: 1 day. Nothing arrives at once. */
export const SUPPLY_MIN_DELIVERY_HOURS = 24;
/** Longest delivery time: 7 days. */
export const SUPPLY_MAX_DELIVERY_HOURS = 168;
/** Delivery times of the daily rotation, whole days. */
export const SUPPLY_DELIVERY_DAYS = { max: 7, min: 1 } as const;
export const SUPPLY_MAX_STOCK = 1_000_000;
export const SUPPLY_MAX_PER_PLAYER = 100;
/** Largest price in either currency (credits: cents, so $1,000,000). */
export const SUPPLY_MAX_PRICE = 100_000_000;
/** Players see a scheduled offer this long before it opens: 7 days. */
export const SUPPLY_PREVIEW_MS = 7 * 86_400_000;
/** Sold out and ended offers stay on the page this long: 1 day. */
export const SUPPLY_LINGER_MS = 86_400_000;
