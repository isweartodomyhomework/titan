// Work package: admin. Admin XP ledger (#1164, new, no legacy table).
//
// One row per grant or take-back. `key` is `source:sourceId:kind`, unique, so
// a replayed hook or a re-run backfill never pays twice. A take-back is a
// negative row with the same source and source id (kind "revoke"); the grant
// it cancels gets `revokedAt`. Totals always come from summing `xp`.
// Written by apps/server/src/services/admin-xp.
import { ADMIN_XP_SOURCES } from "@hype/contracts/admin-xp";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const ADMIN_XP_KINDS = ["grant", "revoke"] as const;
export type AdminXpKind = (typeof ADMIN_XP_KINDS)[number];

const adminXpEventSchema = new Schema(
	{
		/** Full XP before the cap and diminishing returns (0 when a rule paid nothing). */
		baseXp: { default: 0, type: Number },
		/** True for rows written by the 90-day backfill (undo removes only these). */
		backfill: { default: false, type: Boolean },
		/** `source:sourceId:kind`. */
		key: { required: true, type: String, unique: true },
		kind: { enum: ADMIN_XP_KINDS, required: true, type: String },
		reason: { default: "", maxlength: 300, type: String },
		/** Grant rows only: when a take-back cancelled it. */
		revokedAt: { default: null, type: Date },
		source: { enum: ADMIN_XP_SOURCES, required: true, type: String },
		sourceId: { required: true, type: String },
		/** Who the action was on (user id or SteamID64), for the same-target rule. */
		target: { default: null, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		/** "Website" or the game server's name. */
		where: { default: "Website", maxlength: 200, type: String },
		/** XP paid (negative for a take-back, 0 when a rule paid nothing). */
		xp: { required: true, type: Number },
	},
	{ collection: "adminxpevents", timestamps: true }
);
adminXpEventSchema.index({ userId: 1, createdAt: -1 });
adminXpEventSchema.index({ userId: 1, target: 1, createdAt: -1 });
adminXpEventSchema.index({ source: 1, sourceId: 1 });
// The latest mute or gag on a player, for an in-game unmute / ungag.
adminXpEventSchema.index({ target: 1, source: 1, createdAt: -1 });

export const AdminXpEventModel = defineModel(
	"AdminXpEvent",
	adminXpEventSchema
);
export type AdminXpEvent = InferSchemaType<typeof adminXpEventSchema>;
