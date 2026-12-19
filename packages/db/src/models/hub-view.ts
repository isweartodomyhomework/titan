// The contracts hub view a player last used (`PUT /api/progression/hub/view`,
// shape in `@hype/contracts/contracts-hub-view`): the filters and sort as the
// page URL's query string, so /contracts opens the way they left it. One row
// per player; no row = the default view.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const hubViewSchema = new Schema(
	{
		/** Normalised query string (`kind=job&sort=reward`), "" for the default. */
		query: { default: "", maxlength: 2000, type: String },
		updatedAt: { required: true, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "hub_views", versionKey: false }
);
hubViewSchema.index({ userId: 1 }, { unique: true });

export const HubViewModel = defineModel("HubView", hubViewSchema);
export type HubViewDoc = InferSchemaType<typeof hubViewSchema>;
