// Titan 3 numbers (`user.memberNumber`, lib/member-numbers.ts): one counter
// document hands out the next number atomically, so no two sign-ins share
// one and a number is never handed out twice.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const memberNumberCounterSchema = new Schema(
	{
		/** Always `MEMBER_COUNTER_ID`. */
		_id: { required: true, type: String },
		/**
		 * True once every player who signed in before the counter existed has
		 * a number (the first backfill). Until then new sign-ins wait for the
		 * backfill, so the numbers keep the order of first sign-in.
		 */
		ready: { default: false, required: true, type: Boolean },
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

/** The one counter document. */
export const MEMBER_COUNTER_ID = "titan3";
