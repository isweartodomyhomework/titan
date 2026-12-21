/** Zod schemas of `GET` and `POST /api/me/rebirth` (types: ./rebirth). */
import { z } from "zod";

import type {
	RebirthInput,
	RebirthRecord,
	RebirthResult,
	RebirthStatus,
} from "./rebirth";
import { CHEST_RARITIES } from "./rebirth-perks";

const count = z.number().int().min(0);
const level = z.number().int().min(1);
const boost = z.number().min(1);
const isoTime = z.iso.datetime();

export const rebirthInputSchema = z.strictObject({
	from: count.describe(
		"Rebirths the player had when they confirmed; a repeat with the same number changes nothing"
	),
}) satisfies z.ZodType<RebirthInput>;

export const rebirthRecordSchema = z.object({
	at: isoTime,
	boost,
	chests: count,
	from: count,
	levelAfter: level,
	levelBefore: level,
	spentXp: count,
	to: count,
}) satisfies z.ZodType<RebirthRecord>;

export const rebirthStatusSchema = z.object({
	badges: z.array(
		z.object({
			earnedAt: isoTime.nullable(),
			rebirths: z.number().int().min(1),
		})
	),
	boost: boost.describe("Career XP multiplier now, 1 without a rebirth"),
	count: count.describe("Rebirths so far"),
	history: z.array(rebirthRecordSchema).describe("Newest first"),
	level: level.describe("Level since the last rebirth, the one people see"),
	lifetimeLevel: level,
	lifetimeXp: count.describe("All XP ever earned, never resets"),
	next: z.object({
		boost,
		level,
		number: z.number().int().min(1),
		xp: count,
	}),
	perks: z
		.object({
			chestFloor: z.enum(CHEST_RARITIES),
			chestLuckPct: count,
			creditPct: count,
			levelUpMinCents: count,
			milestones: z.array(z.number().int().min(1)),
		})
		.describe(
			"Rebirth perks now: credit bonus, level-up chest luck and floor, level-up credit floor, milestones reached"
		),
	plan: z
		.object({
			boost,
			chests: count,
			levelAfter: level,
			spentXp: count,
			to: count,
		})
		.nullable()
		.describe("What a confirm does now, null while the level is too low"),
	xp: count.describe("XP since the last rebirth"),
}) satisfies z.ZodType<RebirthStatus>;

export const rebirthResultSchema = z.object({
	rebirth: rebirthRecordSchema,
	status: rebirthStatusSchema,
}) satisfies z.ZodType<RebirthResult>;
