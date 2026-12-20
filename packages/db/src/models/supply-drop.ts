// Work package: commerce. Supply Store daily rotation (new, no legacy table).
//
// Every UTC day at 00:00 the server puts two shelves on sale for 24 hours,
// each pick an ordinary SupplyOffer: the daily drop (rare items from a pool
// staff curate) and the daily deals (pricey shop items at a discount). This
// file holds the settings, the drop pool, the staff plans per day (pin or
// skip an item) and the record of each day's rotation.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

/** The one settings row (`key`). */
export const SUPPLY_DROP_SETTINGS_KEY = "daily-drop";

/* -------------------------------------------------------------------------- */
/* SupplyDropSettings: the one row staff edit. `rarities` and `deals` are      */
/* validated by the contract schema on every read and write                    */
/* (supplyDropSettingsSchema); missing fields read as the defaults.            */
/* -------------------------------------------------------------------------- */
const supplyDropSettingsSchema = new Schema(
	{
		/** The daily deals shelf: { enabled, minCount, maxCount, topPercent, … } */
		deals: { default: {}, type: Mixed },
		// No schema defaults on these: a field staff never saved must stay
		// missing so it reads as SUPPLY_DROP_DEFAULTS (mergeDropSettings).
		// Defaults here were written into the row by the first run's upsert
		// and froze the old 4 to 6 item drop after the defaults changed.
		enabled: { type: Boolean },
		key: { required: true, type: String, unique: true },
		markupPercent: { type: Number },
		maxCount: { type: Number },
		minCount: { type: Number },
		/** Orders of one drop item one player may hold. */
		perPlayerLimit: { type: Number },
		/** { [quality]: { floorPrice, stock, weight } } */
		rarities: { default: {}, type: Mixed },
		/** When the starting pool was filled (once, by the first run). */
		seededAt: { default: null, type: Date },
	},
	{ collection: "supply_drop_settings", minimize: false, timestamps: true }
);
export const SupplyDropSettingsModel = defineModel(
	"SupplyDropSettings",
	supplyDropSettingsSchema
);
export type SupplyDropSettingsDoc = InferSchemaType<
	typeof supplyDropSettingsSchema
>;

/* -------------------------------------------------------------------------- */
/* SupplyDropPoolEntry: one item the daily drop may pick (deals need no pool:  */
/* they come from the shop itself).                                            */
/* -------------------------------------------------------------------------- */
const supplyDropPoolEntrySchema = new Schema(
	{
		addedById: { default: null, ref: "User", type: ObjectId },
		itemId: { ref: "StoreItem", required: true, type: ObjectId, unique: true },
		/** Own weight; null = the weight of the item's rarity. */
		weight: { default: null, type: Number },
	},
	{ collection: "supply_drop_pool", timestamps: true }
);
export const SupplyDropPoolEntryModel = defineModel(
	"SupplyDropPoolEntry",
	supplyDropPoolEntrySchema
);
export type SupplyDropPoolEntryDoc = InferSchemaType<
	typeof supplyDropPoolEntrySchema
>;

/* -------------------------------------------------------------------------- */
/* SupplyDropPlan: staff choices for one coming day.                           */
/* -------------------------------------------------------------------------- */
const supplyDropPlanSchema = new Schema(
	{
		/** UTC calendar day, `YYYY-MM-DD`. */
		day: { required: true, type: String, unique: true },
		/**
		 * Always on sale that day (when they can be priced): a pool item in
		 * the drop, a shop item in the deals.
		 */
		pins: { default: [], type: [ObjectId] },
		/** Never on sale that day (drop or deal). */
		skips: { default: [], type: [ObjectId] },
		updatedById: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "supply_drop_plans", timestamps: true }
);
export const SupplyDropPlanModel = defineModel(
	"SupplyDropPlan",
	supplyDropPlanSchema
);

/* -------------------------------------------------------------------------- */
/* SupplyDailyDrop: the rotation of one UTC day (drop and deals). Unique `day` */
/* and the transaction that creates it with its offers make a rotation happen  */
/* once, on every replica.                                                     */
/* -------------------------------------------------------------------------- */
const supplyDropPickSchema = new Schema(
	{
		/** Currency of `price` (gems for the rarest drops). */
		currency: { default: "credits", enum: ["credits", "gems"], type: String },
		/** Deals: percent off the shop price; null for drops. */
		discount: { default: null, type: Number },
		itemId: { ref: "StoreItem", required: true, type: ObjectId },
		kind: { default: "drop", enum: ["drop", "deal"], type: String },
		offerId: { ref: "SupplyOffer", required: true, type: ObjectId },
		price: { required: true, type: Number },
		stock: { required: true, type: Number },
	},
	{ _id: false }
);
const supplyDailyDropSchema = new Schema(
	{
		day: { required: true, type: String, unique: true },
		endsAt: { required: true, type: Date },
		picks: { default: [], type: [supplyDropPickSchema] },
		startsAt: { required: true, type: Date },
	},
	{ collection: "supply_daily_drops", timestamps: true }
);
export const SupplyDailyDropModel = defineModel(
	"SupplyDailyDrop",
	supplyDailyDropSchema
);
export type SupplyDailyDropDoc = InferSchemaType<typeof supplyDailyDropSchema>;
