// Work package: guilds
//
// guild_week_scores - one row per (guild, closed week): the guild's weekly
// score (its best COUNTED_MEMBERS members' points on the week's picked
// contracts), every member who scored, the week's best member, and the
// guild's place among the guilds that scored that week. New collection only:
// written once when a week closes (services/guilds/week-scores.ts); `place`
// and `of` are added once every guild's week of that Monday is scored.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const memberPointsSchema = new Schema(
	{
		/** Counted points: each pick's part capped at 20% of its goal, summed. */
		points: { required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ _id: false }
);

const guildWeekScoreSchema = new Schema(
	{
		/** The member with the most points; unset when nobody scored. */
		best: { type: memberPointsSchema },
		/** Members whose points made the score (at most COUNTED_MEMBERS). */
		counted: { required: true, type: Number },
		guildId: { ref: "Guild", required: true, type: ObjectId },
		/** Every member who scored, highest first. */
		members: { default: [], type: [memberPointsSchema] },
		/** Guilds that scored that week; set with `place`. */
		of: { type: Number },
		/** 1 for the best score of the week; null without points. */
		place: { type: Number },
		/** When `place` and `of` were set. */
		placedAt: { type: Date },
		/** The guild's weekly score. */
		score: { required: true, type: Number },
		/** Monday 00:00 UTC (guilds-week `weekStart`). */
		weekStart: { required: true, type: Date },
	},
	{ collection: "guild_week_scores", timestamps: true }
);
/** One row per guild and week. */
guildWeekScoreSchema.index(
	Object.fromEntries([
		["guildId", 1],
		["weekStart", 1],
	]),
	{ unique: true }
);
/** A week's table, best first. */
guildWeekScoreSchema.index(
	Object.fromEntries([
		["weekStart", 1],
		["score", -1],
	])
);

export const GuildWeekScoreModel = defineModel(
	"GuildWeekScore",
	guildWeekScoreSchema
);
export type GuildWeekScore = InferSchemaType<typeof guildWeekScoreSchema>;
