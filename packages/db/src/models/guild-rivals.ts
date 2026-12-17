// Work package: guilds
//
// guild_rivals - one row per (guild, week) the guild had a rival: who it was
// (with the rival's look when paired, for when it is renamed or gone), what
// the pair was matched on, and once the week is placed both scores and
// whether this guild won the Rival Cup. Each pair is two rows, one per side.
// New collection only: written by services/guilds/rivals.ts. Looks only:
// winning pays nothing.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const rivalLookSchema = new Schema(
	{
		color: { required: true, type: String },
		emblem: { required: true, type: String },
		name: { required: true, type: String },
		tag: { required: true, type: String },
	},
	{ _id: false }
);

const guildRivalSchema = new Schema(
	{
		guildId: { ref: "Guild", required: true, type: ObjectId },
		/** Members who scored in the week before the pairing (both sides). */
		ourActive: { required: true, type: Number },
		/** Average weekly score of up to 4 weeks before the pairing. */
		ourAverage: { required: true, type: Number },
		/** Set when the week is placed. */
		ourScore: { type: Number },
		rival: { required: true, type: rivalLookSchema },
		rivalId: { ref: "Guild", required: true, type: ObjectId },
		/** When the scores and `won` were written. */
		settledAt: { type: Date },
		theirActive: { required: true, type: Number },
		theirAverage: { required: true, type: Number },
		theirScore: { type: Number },
		/** Monday 00:00 UTC of the week the pair races in. */
		weekStart: { required: true, type: Date },
		/** True: this guild scored more than its rival (a draw is no cup). */
		won: { type: Boolean },
	},
	{ collection: "guild_rivals", timestamps: true }
);
/** One rival per guild and week; also a guild's cups (guildId first). */
guildRivalSchema.index(
	Object.fromEntries([
		["guildId", 1],
		["weekStart", 1],
	]),
	{ unique: true }
);
/** The rows of one week still to settle. */
guildRivalSchema.index(
	Object.fromEntries([
		["weekStart", 1],
		["settledAt", 1],
	])
);

export const GuildRivalModel = defineModel("GuildRival", guildRivalSchema);
export type GuildRival = InferSchemaType<typeof guildRivalSchema>;
