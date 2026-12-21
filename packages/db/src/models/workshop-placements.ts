// Work package: workshop — where an item submission goes when accepted
// (#1352): the destination its creator picked (or a moderator changed) and
// the price there, one per submission. No row = the Shop at the
// submission's suggested price. Ids and rules: @hype/contracts/workshop-destinations.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const workshopPlacementSchema = new Schema(
	{
		/** null when the destination has no price (chest pool, battle pass). */
		currency: { default: null, enum: ["credits", "gems"], type: String },
		/** "shop", "supply", "chest:<chest item id>", "battlepass:<season id>". */
		destination: { required: true, type: String },
		/** The store item the accept made, once placed. */
		itemId: { default: null, ref: "StoreItem", type: ObjectId },
		/** When the accept put it there. */
		placedAt: { default: null, type: Date },
		/** credits: cents; gems: whole gems. */
		price: { default: 0, min: 0, type: Number },
		submissionId: {
			ref: "WorkshopSubmission",
			required: true,
			type: ObjectId,
			unique: true,
		},
		/** Who set it last (the creator or a moderator). */
		updatedById: { ref: "User", type: ObjectId },
	},
	{ collection: "workshop_placements", timestamps: true }
);

export const WorkshopPlacementModel = defineModel(
	"WorkshopPlacement",
	workshopPlacementSchema
);
export type WorkshopPlacementDoc = InferSchemaType<
	typeof workshopPlacementSchema
>;
