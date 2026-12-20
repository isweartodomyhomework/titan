// Legend badges (#870): one row per player and legend (slot) they helped
// bring down. Written only by apps/server/src/services/legends/badges.ts,
// which recomputes the row from the ledger, so running it again never makes a
// second badge (unique steamId + slot).
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const legendBadgeSchema = new Schema(
	{
		bestRank: { default: null, type: Number },
		defeats: { default: 1, type: Number },
		grantedAt: { required: true, type: Date },
		lastBeatenAt: { required: true, type: Date },
		name: { required: true, type: String },
		slot: { required: true, type: Number },
		steamId: { required: true, type: String },
		/** 0 Bronze, 1 Silver, 2 Gold (@hype/contracts/legends-badges). */
		tier: { default: 0, type: Number },
	},
	{ collection: "legend_badges", timestamps: true }
);
legendBadgeSchema.index({ steamId: 1, slot: 1 }, { unique: true });

export const LegendBadgeModel = defineModel("LegendBadge", legendBadgeSchema);
export type LegendBadgeRow = InferSchemaType<typeof legendBadgeSchema>;
