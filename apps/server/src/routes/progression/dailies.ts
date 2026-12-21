// Work package: progression — daily tasks (legacy collect_daily*.php + Daily Tasks modal).
import type {
	DailiesState,
	DailyClaimResponse,
} from "@hype/contracts/progression";
import { ProfileModel } from "@hype/db";
import { WEEKLY_REWARD_TIERS } from "@hype/game-contract";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentUser,
	HttpError,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { secondsSince } from "../../services/game/players-chat/playtime";
import { hoursOf } from "../../services/game/players-chat/util";
import {
	claimDailyTask,
	DAILY_TASK_DEFS,
	DAILY_TASKS,
	type DailyProfileLike,
	dailyStatus,
	STREAK_MAX_DAY,
	streakPearls,
} from "../../services/progression/dailies";

const TAGS = ["progression"];

interface DailyProfile extends DailyProfileLike {
	/** Weekly playtime claim flags (`flag` of WEEKLY_REWARD_TIERS). */
	weekly?: Partial<
		Record<(typeof WEEKLY_REWARD_TIERS)[number]["flag"], number>
	> | null;
}

/** The items of one weekly tier as the client shows them. */
const rewardItems = (
	items: readonly { name: string; quality: string; qty: number }[]
) =>
	items.map((item) => ({
		name: item.name,
		quality: item.quality,
		qty: item.qty,
	}));

/** Typed against the client contract so the server cannot drift from it. */
async function loadState(userId: string): Promise<DailiesState> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ activityStreak: 1, daily: 1, gems: 1, steamId: 1, weekly: 1 }
	).lean<DailyProfile & { gems?: number; steamId?: string }>();
	if (!profile) {
		throw new HttpError(404, "PROFILE_NOT_FOUND", "Profile not found");
	}
	const weekSeconds = profile.steamId
		? await secondsSince(profile.steamId, new Date(), 7)
		: 0;
	const streak = profile.activityStreak ?? 0;
	return {
		gems: profile.gems ?? 0,
		streak: {
			day: streak,
			maxDay: STREAK_MAX_DAY,
			pearls: streakPearls(streak),
		},
		tasks: dailyStatus(profile).map((s) => ({
			...s,
			...DAILY_TASK_DEFS[s.key],
		})),
		// The tiers the game grants (claimed in game; reset every Monday).
		weekly: WEEKLY_REWARD_TIERS.map((tier) => ({
			claimed: Number(profile.weekly?.[tier.flag] ?? 0) !== 0,
			hours: tier.hours,
			items: rewardItems(tier.items),
			key: tier.key,
			reward: tier.label,
		})),
		weeklyHours: hoursOf(weekSeconds),
	};
}

export const dailiesRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({ summary: "Daily tasks, streak and weekly flags", tags: TAGS }),
		requireUser,
		async (c) => c.json(await loadState(currentUser(c).id))
	)
	.post(
		"/:task/claim",
		describe({
			summary: "Claim a daily task reward (gems; 24h cooldown per task)",
			tags: TAGS,
		}),
		requireUser,
		rateLimit({ key: "progression.daily", max: 20, windowMs: 60_000 }),
		idempotent(),
		validate("param", z.object({ task: z.enum(DAILY_TASKS) })),
		async (c) => {
			const user = currentUser(c);
			const { task } = c.req.valid("param");
			const result = await claimDailyTask(user.id, task);
			const body: DailyClaimResponse = {
				...result,
				state: await loadState(user.id),
			};
			return c.json(body);
		}
	);
