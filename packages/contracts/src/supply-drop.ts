/**
 * Supply Store daily rotation: every day at 00:00 UTC two shelves fill up
 * for 24 hours.
 *
 * - Daily drop: a few rare items the shop does not sell, from a pool staff
 *   curate, with stock per rarity and 1 per player.
 * - Daily deals: a few of the shop's priciest items at a discount, with the
 *   shop price struck through.
 *
 * Each pick is an ordinary Supply offer (`rotation: "drop" | "deal"`). These
 * contracts cover the settings, the drop pool and the day plans staff edit.
 *
 * Prices are credits in cents. Days are UTC calendar days, `YYYY-MM-DD`.
 */
import { z } from "zod";

import {
	SUPPLY_MAX_PER_PLAYER,
	SUPPLY_MAX_PRICE,
	SUPPLY_ROTATIONS,
} from "./supply-limits";

export const SUPPLY_DROP_LIMITS = {
	/** Items per shelf. */
	count: { max: 8, min: 1 },
	/** Deal discounts, whole percent, in steps of `step`. */
	discount: { max: 90, min: 5, step: 5 },
	/** Markup on the Marketplace median, whole percent (100 = the median). */
	markupPercent: { max: 300, min: 100 },
	/** Days ahead staff can plan (pin or skip). */
	planDays: 14,
	/** Pins or skips of one day. */
	planItems: 8,
	/** Items in the pool. */
	pool: 500,
	/** Units of one pick. */
	stock: { max: 10_000, min: 1 },
	/** Share of the shop (priciest first) deals are picked from, percent. */
	topPercent: { max: 100, min: 1 },
	/** Relative chance of an item or a rarity; 0 = never picked. */
	weight: { max: 1000, min: 0 },
} as const;

/** Picks of the last days are not picked again. */
export const SUPPLY_DROP_NO_REPEAT_DAYS = 7;
/** Marketplace sales an item needs in the last 30 days to be priced from them. */
export const SUPPLY_DROP_MIN_SALES = 3;

/** Rarities a drop can hold (Common is not rare; Titanium is staff only). */
export const SUPPLY_DROP_QUALITIES = [
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
	"Mythic",
	"Holy",
	"Divine",
	"Grand",
	"Sacred",
	"Exotic",
	"Corrupted",
	"Lost",
] as const;
export type SupplyDropQuality = (typeof SUPPLY_DROP_QUALITIES)[number];

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u, "Invalid day");
const idSchema = z.string().regex(/^[a-f0-9]{24}$/iu, "Invalid id");
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const weightSchema = int(
	SUPPLY_DROP_LIMITS.weight.min,
	SUPPLY_DROP_LIMITS.weight.max
);
const countSchema = int(
	SUPPLY_DROP_LIMITS.count.min,
	SUPPLY_DROP_LIMITS.count.max
);
const stockSchema = int(
	SUPPLY_DROP_LIMITS.stock.min,
	SUPPLY_DROP_LIMITS.stock.max
);
const discountSchema = int(
	SUPPLY_DROP_LIMITS.discount.min,
	SUPPLY_DROP_LIMITS.discount.max
).refine((d) => d % SUPPLY_DROP_LIMITS.discount.step === 0, {
	message: `Discounts go in steps of ${SUPPLY_DROP_LIMITS.discount.step}%`,
});
const perPlayerSchema = int(1, SUPPLY_MAX_PER_PLAYER);

/** Weight, stock and lowest price of one rarity. */
export const supplyDropRaritySchema = z.object({
	/** Lowest price, in credit cents: the price when the item has no market. */
	floorPrice: int(1, SUPPLY_MAX_PRICE),
	stock: stockSchema,
	weight: weightSchema,
});
export type SupplyDropRarity = z.infer<typeof supplyDropRaritySchema>;

/** The daily deals shelf. */
export const supplyDealSettingsSchema = z
	.object({
		enabled: z.boolean(),
		/** Highest discount, whole percent (the rarest roll). */
		maxDiscount: discountSchema,
		maxCount: countSchema,
		/** Items dearer than this (cents) are never a deal. */
		maxItemPrice: int(1, SUPPLY_MAX_PRICE),
		/** Stock of the cheapest item of the tier. */
		maxStock: stockSchema,
		/** Lowest discount, whole percent (the most common roll). */
		minDiscount: discountSchema,
		minCount: countSchema,
		/** Stock of the priciest item of the tier. */
		minStock: stockSchema,
		perPlayerLimit: perPlayerSchema,
		/** Deals come from this share of the shop, priciest first. */
		topPercent: int(
			SUPPLY_DROP_LIMITS.topPercent.min,
			SUPPLY_DROP_LIMITS.topPercent.max
		),
	})
	.strict()
	.refine((s) => s.minCount <= s.maxCount, {
		message: "The fewest deals cannot be more than the most",
		path: ["minCount"],
	})
	.refine((s) => s.minDiscount <= s.maxDiscount, {
		message: "The lowest discount cannot be above the highest",
		path: ["minDiscount"],
	})
	.refine((s) => s.minStock <= s.maxStock, {
		message: "The lowest stock cannot be above the highest",
		path: ["minStock"],
	});
export type SupplyDealSettings = z.infer<typeof supplyDealSettingsSchema>;

/** PUT /api/commerce/admin/supply/daily-drop/settings */
export const supplyDropSettingsSchema = z
	.object({
		deals: supplyDealSettingsSchema,
		/** The daily drop shelf is on. */
		enabled: z.boolean(),
		markupPercent: int(
			SUPPLY_DROP_LIMITS.markupPercent.min,
			SUPPLY_DROP_LIMITS.markupPercent.max
		),
		maxCount: countSchema,
		minCount: countSchema,
		/** Orders of one drop item one player may hold. */
		perPlayerLimit: perPlayerSchema,
		/** Every rarity of SUPPLY_DROP_QUALITIES. */
		rarities: z.object(
			Object.fromEntries(
				SUPPLY_DROP_QUALITIES.map((q) => [q, supplyDropRaritySchema])
			) as Record<SupplyDropQuality, typeof supplyDropRaritySchema>
		),
	})
	.strict()
	.refine((s) => s.minCount <= s.maxCount, {
		message: "The smallest drop cannot be larger than the largest",
		path: ["minCount"],
	});
export type SupplyDropSettings = z.infer<typeof supplyDropSettingsSchema>;

const rarity = (floorPrice: number, stock: number, weight: number) => ({
	floorPrice,
	stock,
	weight,
});

/**
 * Used until staff save their own. Drop: 4 to 6 items, rarer is less likely
 * and scarcer (25 down to 5 units); floors are about 1.5 times the shop
 * median of the same rarity. Deals: 4 to 6 of the priciest 30% of the shop,
 * 15% to 40% off, 25 (priciest) to 100 units, 2 per player.
 */
export const SUPPLY_DROP_DEFAULTS: SupplyDropSettings = {
	deals: {
		enabled: true,
		maxCount: 6,
		maxDiscount: 40,
		maxItemPrice: 99_999,
		maxStock: 100,
		minCount: 4,
		minDiscount: 15,
		minStock: 25,
		perPlayerLimit: 2,
		topPercent: 30,
	},
	enabled: true,
	markupPercent: 110,
	maxCount: 6,
	minCount: 4,
	perPlayerLimit: 1,
	rarities: {
		Corrupted: rarity(499_999, 5, 2),
		Divine: rarity(499_999, 5, 2),
		Epic: rarity(44_999, 15, 30),
		Exotic: rarity(499_999, 5, 2),
		Grand: rarity(499_999, 5, 2),
		Holy: rarity(299_999, 5, 4),
		Legendary: rarity(89_999, 10, 15),
		Lost: rarity(499_999, 5, 2),
		Mythic: rarity(249_999, 5, 6),
		Rare: rarity(8999, 20, 45),
		Sacred: rarity(499_999, 5, 2),
		Uncommon: rarity(4999, 25, 20),
	},
};

/* -------------------------------- responses ------------------------------- */

const itemRefSchema = z.object({
	id: z.string(),
	image: z.string(),
	name: z.string(),
	quality: z.string(),
	type: z.string(),
});
export type SupplyDropItemRef = z.infer<typeof itemRefSchema>;

export const supplyDropPoolEntrySchema = itemRefSchema.extend({
	addedAt: z.string(),
	/** Why it cannot be picked right now; null = it can. */
	blocked: z.string().nullable(),
	/** Last day it was in a drop, or null. */
	lastDropDay: z.string().nullable(),
	/** Marketplace median of the last 30 days (cents); null = too few sales. */
	marketValue: z.number().int().nullable(),
	/** What it would cost in a drop today (cents); null = no price. */
	price: z.number().int().nullable(),
	/** Own weight; null = its rarity's weight. */
	weight: z.number().int().nullable(),
});
export type SupplyDropPoolEntry = z.infer<typeof supplyDropPoolEntrySchema>;

export const supplyDropPickSchema = itemRefSchema.extend({
	/** Shop price struck through (deals); null for drops. */
	compareAtPrice: z.number().int().nullable(),
	/** Percent off the shop price (deals); null for drops. */
	discount: z.number().int().nullable(),
	kind: z.enum(SUPPLY_ROTATIONS),
	offerId: z.string(),
	price: z.number().int(),
	/** Orders holding a unit (waiting, arrived or stopped by staff). */
	sold: z.number().int(),
	stockRemaining: z.number().int(),
	stockTotal: z.number().int(),
});
export type SupplyDropPick = z.infer<typeof supplyDropPickSchema>;

export const supplyDropDaySchema = z.object({
	day: z.string(),
	endsAt: z.string(),
	picks: z.array(supplyDropPickSchema),
	startsAt: z.string(),
});
export type SupplyDropDay = z.infer<typeof supplyDropDaySchema>;

export const supplyDropPlanSchema = z.object({
	day: z.string(),
	pins: z.array(itemRefSchema),
	skips: z.array(itemRefSchema),
});
export type SupplyDropPlan = z.infer<typeof supplyDropPlanSchema>;

/** GET /api/commerce/admin/supply/daily-drop */
export const supplyDropAdminSchema = z.object({
	/** Today's rotation; null before it ran (or when nothing could be picked). */
	current: supplyDropDaySchema.nullable(),
	/** The 7 days before today, newest first (days without a rotation left out). */
	history: z.array(supplyDropDaySchema),
	/** Next 00:00 UTC. */
	nextAt: z.string(),
	now: z.string(),
	/** Days from today on that have pins or skips, soonest first. */
	plans: z.array(supplyDropPlanSchema),
	pool: z.array(supplyDropPoolEntrySchema),
	settings: supplyDropSettingsSchema,
	today: z.string(),
});
export type SupplyDropAdmin = z.infer<typeof supplyDropAdminSchema>;

/** GET /api/commerce/admin/supply/daily-drop/items?q= */
export const supplyDropItemSearchSchema = z.object({
	items: z.array(
		itemRefSchema.extend({
			/** Why it cannot join the drop pool; null = it can. */
			blocked: z.string().nullable(),
			/** Why it cannot be a daily deal; null = it can be pinned as one. */
			dealBlock: z.string().nullable(),
			inPool: z.boolean(),
			/** Shop price (cents); null when the shop does not sell it. */
			price: z.number().int().nullable(),
		})
	),
});
export type SupplyDropItemSearch = z.infer<typeof supplyDropItemSearchSchema>;

/* -------------------------------- requests -------------------------------- */

/** POST /api/commerce/admin/supply/daily-drop/pool */
export const supplyDropPoolAddSchema = z.object({
	itemIds: z.array(idSchema).min(1).max(50),
});
export type SupplyDropPoolAddInput = z.input<typeof supplyDropPoolAddSchema>;

/** PATCH /api/commerce/admin/supply/daily-drop/pool/:itemId */
export const supplyDropPoolPatchSchema = z.object({
	/** null = use the rarity's weight. */
	weight: weightSchema.nullable(),
});
export type SupplyDropPoolPatchInput = z.input<
	typeof supplyDropPoolPatchSchema
>;

/**
 * PUT /api/commerce/admin/supply/daily-drop/plans/:day. A pin goes to the
 * shelf it fits: a pool item to the drop, a shop item to the deals. Empty
 * lists clear the day.
 */
export const supplyDropPlanInputSchema = z.object({
	pins: z.array(idSchema).max(SUPPLY_DROP_LIMITS.planItems),
	skips: z.array(idSchema).max(SUPPLY_DROP_LIMITS.planItems),
});
export type SupplyDropPlanInput = z.input<typeof supplyDropPlanInputSchema>;

export const supplyDropDayParamSchema = z.object({ day: daySchema });
export const supplyDropItemParamSchema = z.object({ itemId: idSchema });
