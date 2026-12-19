// Legend loot (#863): one row per player and loot moment of a legend, the
// grant record that makes every payout exactly-once:
// - `life` is the moment: "defeat" when the legend was beaten, or
//   `<serverId>:<life>` for a robot a server killed. Unique per boss, life
//   and player: a retry or a second run never pays twice.
// - `capKey` is "defeat", or `<UTC day>#<n>` for the n-th robot drop of the
//   day. Unique per boss and player: no more robot drops a day than the cap,
//   however often the robot respawns.
// - `seed` replays the roll (services/legends/loot-roll.ts).
// LegendLootRun marks a beaten boss whose defeat loot went out to everyone,
// so the catch-up job skips it.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const legendLootDropSchema = new Schema(
	{
		/** Credits in cents, or gems; null for an item. */
		amount: { default: null, type: Number },
		/** The granted copy of an item, card or crate. */
		inventoryId: { default: null, type: ObjectId },
		itemId: { default: null, ref: "StoreItem", type: ObjectId },
		/** `credits` | `gems` | `card` | `crate` | `item`. */
		kind: { required: true, type: String },
		name: { required: true, type: String },
		quality: { default: null, type: String },
	},
	{ _id: false }
);

const legendLootSchema = new Schema(
	{
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		capKey: { required: true, type: String },
		/** The player's damage that earned it (on the legend, or on the robot). */
		damage: { min: 0, required: true, type: Number },
		/** UTC day of the grant (YYYY-MM-DD). */
		day: { required: true, type: String },
		drops: { default: [], type: [legendLootDropSchema] },
		life: { required: true, type: String },
		luck: { default: 0, type: Number },
		/** `defeat` | `robot`. */
		moment: { enum: ["defeat", "robot"], required: true, type: String },
		rank: { min: 1, required: true, type: Number },
		season: { required: true, type: Number },
		seed: { required: true, type: String },
		serverId: { default: null, ref: "GameServer", type: ObjectId },
		slot: { required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "legends_loot", timestamps: true }
);
legendLootSchema.index({ bossId: 1, life: 1, steamId: 1 }, { unique: true });
legendLootSchema.index({ bossId: 1, steamId: 1, capKey: 1 }, { unique: true });
// The boss page (newest first) and a profile's loot.
legendLootSchema.index({ bossId: 1, createdAt: -1 });
legendLootSchema.index({ steamId: 1, createdAt: -1 });

export const LegendLootModel = defineModel("LegendLoot", legendLootSchema);
export type LegendLoot = InferSchemaType<typeof legendLootSchema>;

const legendLootRunSchema = new Schema(
	{
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		/** Every player above the floor has their defeat row. */
		doneAt: { default: null, type: Date },
		/** Players paid by the last run, and the ones that failed (retried). */
		failed: { default: 0, type: Number },
		paid: { default: 0, type: Number },
		players: { default: 0, type: Number },
	},
	{ collection: "legends_loot_runs", timestamps: true }
);
legendLootRunSchema.index({ bossId: 1 }, { unique: true });

export const LegendLootRunModel = defineModel(
	"LegendLootRun",
	legendLootRunSchema
);
export type LegendLootRun = InferSchemaType<typeof legendLootRunSchema>;
