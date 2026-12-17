// Rebirth history (#675): one row per confirm on `POST /api/me/rebirth`. The
// player's current numbers are `Profile.rebirth`; this keeps when and from
// where, and answers a repeated confirm with the first result.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const rebirthRecordSchema = new Schema(
	{
		at: { required: true, type: Date },
		/** Career XP multiplier after it. */
		boost: { min: 1, required: true, type: Number },
		/** Legendary chests given, one per rebirth. */
		chests: { min: 1, required: true, type: Number },
		/** Rebirths before and after it. */
		from: { min: 0, required: true, type: Number },
		levelAfter: { min: 1, required: true, type: Number },
		levelBefore: { min: 1, required: true, type: Number },
		/** Lifetime XP at the confirm. */
		score: { min: 0, required: true, type: Number },
		spentXp: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		to: { min: 1, required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "rebirths", versionKey: false }
);
// One confirm per starting count: a double click can never write two rows.
rebirthRecordSchema.index({ userId: 1, from: 1 }, { unique: true });

export const RebirthModel = defineModel("Rebirth", rebirthRecordSchema);
export type RebirthDoc = InferSchemaType<typeof rebirthRecordSchema>;
