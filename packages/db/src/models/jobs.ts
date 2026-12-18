// Scheduler models: the delayed job queue (apps/server/src/jobs/queue).
// The job lock and run bookkeeping (`JobRun`) live in ./core.ts.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/* -------------------------------------------------------------------------- */
/* DelayedJob: "run job `name` at `runAt`", one row per (name, key).          */
/* -------------------------------------------------------------------------- */
const delayedJobSchema = new Schema(
	{
		/** Claims of this row so far (a claim that runs into a busy job lock gives it back). */
		attempts: { default: 0, type: Number },
		/**
		 * What the row is for, unique per job: the id of the record whose due
		 * time it carries ("giveaway id", "event id:report"). Scheduling the
		 * same (name, key) again moves `runAt` (upsert), so it is idempotent.
		 */
		key: { required: true, type: String },
		/** Last failure of a run started from this row (cleared on success, since the row is deleted). */
		lastError: { type: String },
		/** Dispatcher instance holding the claim (`host:pid:random`). */
		lockedBy: { type: String },
		/** Claim lease: another dispatcher may claim the row again after this. */
		lockedUntil: { default: () => new Date(0), type: Date },
		/** Registered job (apps/server/src/jobs) the row wakes. */
		name: { required: true, type: String },
		/** When the job must run (the record's due time). */
		runAt: { required: true, type: Date },
	},
	{ collection: "delayed_jobs", timestamps: true, versionKey: false }
);
delayedJobSchema.index({ key: 1, name: 1 }, { unique: true });
// Next due row and per-job claims.
delayedJobSchema.index({ name: 1, runAt: 1 });
delayedJobSchema.index({ runAt: 1 });
// Expired claims (dispatcher crash recovery).
delayedJobSchema.index({ lockedUntil: 1 });

export const DelayedJobModel = defineModel("DelayedJob", delayedJobSchema);
export type DelayedJob = InferSchemaType<typeof delayedJobSchema>;

/* -------------------------------------------------------------------------- */
/* DeadJob: a delayed run that failed QUEUE_MAX_ATTEMPTS times (dead letter). */
/* Kept until staff requeue it (POST /api/jobs/:name/dead/requeue), never    */
/* dropped silently.                                                          */
/* -------------------------------------------------------------------------- */
const deadJobSchema = new Schema(
	{
		/** Failed runs before the row was dead-lettered. */
		attempts: { required: true, type: Number },
		/** Times the same (name, key) was dead-lettered. */
		deaths: { min: 1, required: true, type: Number },
		/** When the row was moved here (last time). */
		failedAt: { required: true, type: Date },
		/** The delayed row key (see DelayedJob.key). */
		key: { required: true, type: String },
		/** Last failure. */
		lastError: { type: String },
		/** Registered job the row was for. */
		name: { required: true, type: String },
		/** Due time the row carried. */
		runAt: { required: true, type: Date },
	},
	{ collection: "delayed_jobs_dead", timestamps: true, versionKey: false }
);
// One dead letter per (name, key): a row that dies again updates it.
deadJobSchema.index({ key: 1, name: 1 }, { unique: true });
deadJobSchema.index({ name: 1, failedAt: -1 });

export const DeadJobModel = defineModel("DeadJob", deadJobSchema);
export type DeadJob = InferSchemaType<typeof deadJobSchema>;
