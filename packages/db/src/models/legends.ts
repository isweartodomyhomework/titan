// Defeat the 7 Legends (the Return of the Legends season event).
//
// - LegendHunt: one per season, the launch and the season end (the hunt ends
//   with the season), and when the crest and the season end were settled.
// - LegendBoss: one per season and slot (1-7). The roster is data loaded by an
//   admin, so no player is named in code. `damage` is the pool taken so far
//   (folded, 0..maxHealth); the boss is beaten when it reaches `maxHealth`.
// - LegendDamage: one per boss and player, the player's own damage (`$inc`ed
//   in the game event transaction), behind the top 10 and the banner.
// - LegendDelta: pending pool changes, inserted by game events (inserts never
//   conflict) and folded into the boss after commit, like the community week
//   (apps/server/src/services/legends/fold.ts). A heal is a negative delta
//   with no player.
// - The community fight (#775, @hype/contracts/legends-fight): the boss keeps
//   its phase (never going back) and the vote's modifier; LegendVote holds one
//   vote per player and boss; LegendOrder one row per boss, order day and
//   code, filled from LegendOrderTick rows (inserted by game events, folded by
//   the `legends-fold` job like the deltas); LegendNews the lines the game
//   plugin prints and the feeds post.
// - Heals (#1002, @hype/contracts/legends-heal): the boss keeps its regen
//   clock, sabotage, healer escort, second wind and counterattack state;
//   LegendHeal one row per heal (the site's tick-up, the plugin's chat line).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";
import { legendLedgerSourceSchema } from "./legends-ledger";

const { ObjectId } = Schema.Types;

const legendHuntSchema = new Schema(
	{
		/** Every legend was beaten and the crest banners went out. */
		crestPaidAt: { type: Date },
		/** End of the season (exclusive): legends still up then got away. */
		endsAt: { required: true, type: Date },
		launchAt: { required: true, type: Date },
		season: { min: 1, required: true, type: Number },
		/** The season ended and the legends' own banners went out. */
		settledAt: { type: Date },
	},
	{ collection: "legends_hunts", timestamps: true }
);
legendHuntSchema.index({ season: 1 }, { unique: true });

export const LegendHuntModel = defineModel("LegendHunt", legendHuntSchema);
export type LegendHunt = InferSchemaType<typeof legendHuntSchema>;

/** A weapon or cosmetic: plain name, and its TF2 item index for the plugin. */
const legendItemSchema = new Schema(
	{
		defindex: { default: null, type: Number },
		name: { required: true, type: String },
		/** Cosmetic look (#860): paint 0xRRGGBB, style index, unusual effect id. */
		paint: { default: null, type: Number },
		style: { default: null, type: Number },
		unusual: { default: null, type: Number },
	},
	{ _id: false }
);

const legendFinalBlowSchema = new Schema(
	{
		steamId: { required: true, type: String },
		userId: { ref: "User", type: ObjectId },
	},
	{ _id: false }
);

const legendBossSchema = new Schema(
	{
		art: { default: null, type: String },
		/** When this boss's banner went out to everyone who hit it. */
		bannersPaidAt: { type: Date },
		beatenAt: { default: null, type: Date },
		/** Main class, or null while it is not known (the plugin skips it). */
		className: { default: null, type: String },
		cosmetics: { default: [], type: [legendItemSchema] },
		/** Last order day checked for a counterattack (#1002). */
		counterDay: { default: null, type: Number },
		/** Pool taken so far, 0..maxHealth (folded from LegendDelta). */
		damage: { default: 0, min: 0, type: Number },
		/** The healer escort died (its kill bonus went in). */
		escortDeadAt: { default: null, type: Date },
		/** The healer escort's health left; null until it joins. */
		escortHp: { default: null, type: Number },
		escortMaxHp: { default: null, type: Number },
		finalBlow: { default: null, type: legendFinalBlowSchema },
		hunt: { ref: "LegendHunt", required: true, type: ObjectId },
		maxHealth: { min: 1, required: true, type: Number },
		/** The vote's winner once it closed (`bounty` | `rally`), else null. */
		modifier: { default: null, type: String },
		name: { required: true, type: String },
		/** Phase reached (`armour` | `weakPoint` | `lastStand`); never goes back. */
		phase: { default: "armour", type: String },
		power: { default: "none", type: String },
		powerText: { default: "", type: String },
		/** Regen (and the escort's heal) is counted up to here. */
		regenAt: { default: null, type: Date },
		robotHealth: { min: 1, required: true, type: Number },
		/** A sabotage order was missed: regen is faster until an order is filled. */
		sabotagedAt: { default: null, type: Date },
		season: { min: 1, required: true, type: Number },
		/** The second wind was spent (healed, or stopped by its order). */
		secondWindAt: { default: null, type: Date },
		slot: { max: 7, min: 1, required: true, type: Number },
		/** The legend's player (their own banner at the season end). */
		steamId: { required: true, type: String },
		team: { enum: ["red", "blu"], required: true, type: String },
		/** Contributor tier XP went out (the boss fell or got away). */
		tiersPaidAt: { type: Date },
		wakesAt: { required: true, type: Date },
		weapons: { default: [], type: [legendItemSchema] },
	},
	{ collection: "legends_bosses", timestamps: true }
);
legendBossSchema.index({ season: 1, slot: 1 }, { unique: true });
legendBossSchema.index({ steamId: 1 });

export const LegendBossModel = defineModel("LegendBoss", legendBossSchema);
export type LegendBoss = InferSchemaType<typeof legendBossSchema>;

const legendDamageSchema = new Schema(
	{
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		damage: { default: 0, min: 0, type: Number },
		steamId: { required: true, type: String },
		/** Contributor tier paid (`bronze`..`australium`), set with `tierPaidAt`. */
		tier: { default: null, type: String },
		tierPaidAt: { type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "legends_damage", timestamps: true }
);
legendDamageSchema.index({ bossId: 1, userId: 1 }, { unique: true });
// The top 10 of a boss.
legendDamageSchema.index({ bossId: 1, damage: -1 });
legendDamageSchema.index({ userId: 1 });
legendDamageSchema.index({ steamId: 1 });

export const LegendDamageModel = defineModel(
	"LegendDamage",
	legendDamageSchema
);
export type LegendDamage = InferSchemaType<typeof legendDamageSchema>;

const legendDeltaSchema = new Schema(
	{
		/** For the ledger (#870, ./legends-ledger.ts): when, what and where. */
		at: { default: null, type: Date },
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		code: { default: null, type: String },
		/** Pool change: damage is positive, a heal negative. */
		delta: { required: true, type: Number },
		kind: { default: null, type: String },
		src: { default: null, type: legendLedgerSourceSchema },
		units: { default: 0, type: Number },
		/** Who dealt it (null for a heal or a kill without a killer). */
		steamId: { default: null, type: String },
		userId: { default: null, ref: "User", type: ObjectId },
	},
	{ collection: "legends_deltas", timestamps: false }
);
legendDeltaSchema.index({ bossId: 1, _id: 1 });

export const LegendDeltaModel = defineModel("LegendDelta", legendDeltaSchema);

const legendVoteSchema = new Schema(
	{
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		/** `bounty` | `rally` (@hype/contracts/legends-fight). */
		choice: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "legends_votes", timestamps: true }
);
legendVoteSchema.index({ bossId: 1, userId: 1 }, { unique: true });
legendVoteSchema.index({ bossId: 1, choice: 1 });

export const LegendVoteModel = defineModel("LegendVote", legendVoteSchema);

const legendOrderSchema = new Schema(
	{
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		/** `robot` or a play code (LEGEND_ORDER_CODES). */
		code: { required: true, type: String },
		/** Order day: whole days since the hunt's launch. */
		day: { min: 0, required: true, type: Number },
		/** End of the order's day. */
		endsAt: { required: true, type: Date },
		goal: { min: 1, required: true, type: Number },
		progress: { default: 0, min: 0, type: Number },
		/** When it was filled, missed or closed (and the bar changed). */
		settledAt: { type: Date },
		/** `open` | `filled` | `missed` | `closed`. */
		status: { default: "open", type: String },
	},
	{ collection: "legends_orders", timestamps: true }
);
legendOrderSchema.index({ bossId: 1, code: 1, day: 1 }, { unique: true });
legendOrderSchema.index({ endsAt: 1, status: 1 });

export const LegendOrderModel = defineModel("LegendOrder", legendOrderSchema);

const legendOrderTickSchema = new Schema(
	{
		amount: { min: 0, required: true, type: Number },
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		code: { required: true, type: String },
		day: { min: 0, required: true, type: Number },
	},
	{ collection: "legends_order_ticks", timestamps: false }
);
legendOrderTickSchema.index({ bossId: 1, day: 1 });

export const LegendOrderTickModel = defineModel(
	"LegendOrderTick",
	legendOrderTickSchema
);

const legendNewsSchema = new Schema(
	{
		at: { required: true, type: Date },
		/** One line per thing that happened (`<bossId>:phase:<phase>`...). */
		key: { required: true, type: String },
		/** Plain text for game chat, Discord and the site feed. */
		text: { required: true, type: String },
	},
	{ collection: "legends_news", timestamps: false }
);
legendNewsSchema.index({ key: 1 }, { unique: true });
// The plugin reads the last hours; older lines go.
legendNewsSchema.index({ at: 1 }, { expireAfterSeconds: 3 * 86_400 });

export const LegendNewsModel = defineModel("LegendNews", legendNewsSchema);

const legendHealSchema = new Schema(
	{
		amount: { min: 0, required: true, type: Number },
		at: { required: true, type: Date },
		bossId: { ref: "LegendBoss", required: true, type: ObjectId },
		/** One heal per thing that healed (`<orderId>:missed`...). */
		key: { required: true, type: String },
		label: { required: true, type: String },
		slot: { max: 7, min: 1, required: true, type: Number },
		/** `regen` | `missed_order` | `sabotage` | `escort` | ... (LEGEND_HEAL_SOURCES). */
		source: { required: true, type: String },
		/** Ready to print: "Legend I · Jun healed 2,000 HP: missed order". */
		text: { required: true, type: String },
	},
	{ collection: "legends_heals", timestamps: false }
);
legendHealSchema.index({ key: 1 }, { unique: true });
legendHealSchema.index({ bossId: 1, at: -1 });
legendHealSchema.index({ at: -1 });

export const LegendHealModel = defineModel("LegendHeal", legendHealSchema);
