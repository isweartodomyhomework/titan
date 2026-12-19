// Titan 3 numbers (`user.titan3Number`, lib/member-numbers.ts): one counter
// document hands out the next number in the same transaction that writes it,
// so no two players share one, a number is never handed out twice and the
// counter is the count of numbered players.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const memberNumberCounterSchema = new Schema(
	{
		/** Always `MEMBER_COUNTER_ID`. */
		_id: { required: true, type: String },
		/**
		 * True once every player with an activity since the launch has a
		 * number (the backfill). Until then new players wait for the backfill,
		 * so the numbers keep the order of first activity.
		 */
		ready: { default: false, required: true, type: Boolean },
		/** Where the last sweep stopped reading the activity logs. */
		scannedTo: { type: Date },
		/** The last number handed out (0: none yet). */
		seq: { default: 0, required: true, type: Number },
	},
	{ collection: "member_number_counters", versionKey: false }
);

export type MemberNumberCounter = InferSchemaType<
	typeof memberNumberCounterSchema
>;

export const MemberNumberCounterModel = defineModel(
	"MemberNumberCounter",
	memberNumberCounterSchema
);

/**
 * The one counter document. ("titan3" was the first numbering, by account
 * creation date; the backfill removes it.)
 */
export const MEMBER_COUNTER_ID = "titan3-activity";
