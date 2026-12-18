// Seasons (new): 1-month seasons aligned to UTC calendar months.
// Season XP mirrors every profile XP grant; the freeze job snapshots the
// final standings and grants the season badges.
//
// New models (no legacy table), next to the progression work package.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const SEASON_STATUSES = ["active", "frozen"] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];

const seasonSchema = new Schema(
	{
		endsAt: { required: true, type: Date }, // exclusive (the 1st of the next month)
		/** Set by the freeze job once standings and badges are written. */
		frozenAt: { type: Date },
		name: { required: true, type: String }, // "Season N"
		number: { min: 1, required: true, type: Number },
		/** Players in the frozen standings. */
		players: { default: 0, min: 0, type: Number },
		/** Set once every top 100 place of the frozen season is paid (or skipped). */
		rewardsPaidAt: { type: Date },
		startsAt: { required: true, type: Date },
		status: {
			default: "active",
			enum: SEASON_STATUSES,
			required: true,
			type: String,
		},
	},
	{ collection: "seasons", timestamps: true }
);
seasonSchema.index({ number: 1 }, { unique: true });
seasonSchema.index({ status: 1, number: 1 });

export const SeasonModel = defineModel("Season", seasonSchema);
export type Season = InferSchemaType<typeof seasonSchema>;

/** One row per (season, player): the season XP, bumped with every XP grant. */
const seasonPlayerSchema = new Schema(
	{
		/** ISO2 code (stats `countryCode`), unset when unknown. Refreshed on every grant. */
		country: { type: String },
		season: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		xp: { default: 0, min: 0, type: Number },
	},
	{ collection: "season_players", timestamps: true }
);
seasonPlayerSchema.index({ season: 1, userId: 1 }, { unique: true });
seasonPlayerSchema.index({ season: 1, xp: -1, _id: 1 });
seasonPlayerSchema.index(
	{ country: 1, season: 1, xp: -1, _id: 1 },
	{ partialFilterExpression: { country: { $exists: true } } }
);
seasonPlayerSchema.index({ steamId: 1, season: -1 });

export const SeasonPlayerModel = defineModel(
	"SeasonPlayer",
	seasonPlayerSchema
);
export type SeasonPlayer = InferSchemaType<typeof seasonPlayerSchema>;

/** Final standings of a frozen season (every player, written by the freeze job). */
const seasonStandingSchema = new Schema(
	{
		country: { type: String },
		/** Rank inside `country` (competition ranking), unset without a country. */
		countryRank: { min: 1, type: Number },
		level: { min: 1, required: true, type: Number },
		/** Competition ranking: ties share the rank (1, 2, 2, 4). */
		rank: { min: 1, required: true, type: Number },
		season: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		xp: { min: 0, required: true, type: Number },
	},
	{ collection: "season_standings", timestamps: true }
);
seasonStandingSchema.index({ season: 1, userId: 1 }, { unique: true });
seasonStandingSchema.index({ season: 1, rank: 1, _id: 1 });
seasonStandingSchema.index(
	{ country: 1, season: 1, countryRank: 1, _id: 1 },
	{ partialFilterExpression: { country: { $exists: true } } }
);
seasonStandingSchema.index({ steamId: 1, season: -1 });

export const SeasonStandingModel = defineModel(
	"SeasonStanding",
	seasonStandingSchema
);
export type SeasonStanding = InferSchemaType<typeof seasonStandingSchema>;

export const SEASON_BADGE_KINDS = [
	"top1",
	"top10",
	"top100",
	"level5",
	"level15",
	"level30",
	"level50",
] as const;
export type SeasonBadgeKind = (typeof SEASON_BADGE_KINDS)[number];

/** Profile badges granted at season end (never currency). Unique per (user, season, kind). */
const seasonBadgeSchema = new Schema(
	{
		kind: { enum: SEASON_BADGE_KINDS, required: true, type: String },
		label: { required: true, type: String }, // "Season 3 top 10"
		season: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "season_badges", timestamps: true }
);
seasonBadgeSchema.index({ userId: 1, season: 1, kind: 1 }, { unique: true });
seasonBadgeSchema.index({ steamId: 1, season: -1 });

export const SeasonBadgeModel = defineModel("SeasonBadge", seasonBadgeSchema);
export type SeasonBadge = InferSchemaType<typeof seasonBadgeSchema>;

export const SEASON_REWARD_STATUSES = ["paid", "skipped"] as const;
export const SEASON_REWARD_SKIPS = ["banned", "deleted"] as const;

/**
 * The season rank reward of one top 100 place (#753): written once per
 * (season, player) when the frozen season is paid. The unique index is the
 * pay-once guard: the row is created in the same transaction as the wallet
 * credits and the chests, so a second run, a retried job or a restart finds
 * the row and pays nothing. A `skipped` row (banned or deleted account) keeps
 * the place from being paid later. A `paid` row is the player's rank badge.
 */
const seasonRewardSchema = new Schema(
	{
		chests: {
			count: { default: 0, min: 0, type: Number },
			tier: { type: String },
		},
		creditsCents: { default: 0, min: 0, type: Number },
		gems: { default: 0, min: 0, type: Number },
		rank: { min: 1, required: true, type: Number },
		season: { min: 1, required: true, type: Number },
		skip: { enum: SEASON_REWARD_SKIPS, type: String },
		status: { enum: SEASON_REWARD_STATUSES, required: true, type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		/** Career XP paid (never season XP). */
		xp: { default: 0, min: 0, type: Number },
	},
	{ collection: "season_rewards", timestamps: true }
);
seasonRewardSchema.index({ season: 1, userId: 1 }, { unique: true });
seasonRewardSchema.index({ season: 1, rank: 1, _id: 1 });
seasonRewardSchema.index({ steamId: 1, season: -1 });

export const SeasonRewardModel = defineModel(
	"SeasonReward",
	seasonRewardSchema
);
export type SeasonReward = InferSchemaType<typeof seasonRewardSchema>;
