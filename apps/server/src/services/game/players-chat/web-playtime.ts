// Active time on titan.tf and in the launcher toward the weekly 10/25/50 h
// rewards (#1206). The launcher's site pages (Servers, feed, profiles) are the
// live site in a native view, so one heartbeat covers both.
//
// The site beats once a minute while a tab is visible and was used in the
// last few minutes (apps/web/src/components/progression/active-time-beat.tsx).
// Here:
// - one credit (60 s) per player per minute, however many tabs, windows or
//   launchers beat: the day bucket's `lastMinute` only moves forward;
// - none while an open game session (GamePresence) counts the time already,
//   so a minute is never counted twice;
// - at most WEB_SECONDS_PER_DAY per UTC day: a script left running earns no
//   more than a long day of real use;
// - the weekly sum (weekly-time.ts) then claims tiers through the same
//   `claimWeeklyRewards` as in game. The site shows the granted tiers, and
//   every game server announces each item with the plugin's own words.
import { GamePresenceModel, ProfileModel, WebPlaytimeDayModel } from "@hype/db";

import { queueInGameBroadcast, rconSafe } from "../../casino/common";
import { runSiteAction, SiteActionError } from "../core/site-ctx";
import type { ObjectId } from "../core/types";
import { claimWeeklyRewards, type GrantedWeeklyTier } from "./playtime";
import { DAY_MS, dayStart, utcDay } from "./util";
import { weeklySeconds } from "./weekly-time";

/** Seconds one heartbeat credits (one minute). */
export const WEB_CREDIT_SECONDS = 60;
/** Web seconds that may count per UTC day (8 h: 50 h stays in reach in a week). */
export const WEB_SECONDS_PER_DAY = 8 * 3600;
/** An open game session seen within this counts as playing (the sweep closes them at 10 min). */
const GAME_SEEN_MS = 10 * 60_000;
/** Days a bucket is kept, as the game buckets. */
const BUCKET_TTL_DAYS = 40;
const DUPLICATE_KEY = 11_000;

/** Why a beat credited nothing. */
export type WebBeatSkip = "cap" | "game" | "minute";

export interface WebBeatResult {
	credited: boolean;
	/** Tiers this beat granted (usually none). */
	granted: GrantedWeeklyTier[];
	skipped: WebBeatSkip | null;
	/** Weekly reward seconds after this beat, game and web. */
	weeklySeconds: number;
}

/** Whole minutes since the epoch: the unit a player is credited in. */
export const minuteOf = (now: Date): number =>
	Math.floor(now.getTime() / 60_000);

/** The in-game "earned from playing N hours this week" line for one item. */
export function announceLine(
	name: string,
	hours: number,
	item: { name: string; qty: number }
): string {
	const who = rconSafe(name).slice(0, 64) || "Someone";
	const what = item.qty > 1 ? `${item.name} (x${item.qty})` : item.name;
	return `${who} has earned from playing ${hours} hours this week: ${rconSafe(what)}`;
}

async function playingNow(steamId: string, now: Date): Promise<boolean> {
	const open = await GamePresenceModel.exists({
		endedAt: null,
		lastSeenAt: { $gte: new Date(now.getTime() - GAME_SEEN_MS) },
		steamId,
	});
	return open !== null;
}

/**
 * The day bucket, created before the transaction so two first beats of a
 * day cannot both insert it.
 */
async function dayBucketId(
	steamId: string,
	userId: string,
	day: string
): Promise<ObjectId> {
	try {
		await WebPlaytimeDayModel.updateOne(
			{ day, steamId },
			{
				$setOnInsert: {
					expiresAt: new Date(
						dayStart(day).getTime() + BUCKET_TTL_DAYS * DAY_MS
					),
					lastMinute: 0,
					seconds: 0,
					userId,
				},
			},
			{ upsert: true }
		);
	} catch (error) {
		if ((error as { code?: number }).code !== DUPLICATE_KEY) {
			throw error;
		}
	}
	const bucket = await WebPlaytimeDayModel.findOne(
		{ day, steamId },
		{ _id: 1 }
	).lean<{ _id: ObjectId }>();
	if (!bucket) {
		throw new SiteActionError(503, "PLAYTIME_BUCKET_MISSING");
	}
	return bucket._id;
}

/**
 * Credit one minute of active site time to the signed-in user and grant any
 * weekly tier it completes.
 */
export async function creditWebMinute(
	userId: string,
	now = new Date()
): Promise<WebBeatResult> {
	const profile = await ProfileModel.findOne({ userId }, { steamId: 1 }).lean<{
		steamId?: string;
	}>();
	const steamId = profile?.steamId;
	if (!steamId) {
		throw new SiteActionError(404, "PROFILE_NOT_FOUND", "No profile");
	}
	if (await playingNow(steamId, now)) {
		return {
			credited: false,
			granted: [],
			skipped: "game",
			weeklySeconds: await weeklySeconds(steamId, now),
		};
	}
	const day = utcDay(now);
	const minute = minuteOf(now);
	const bucketId = await dayBucketId(steamId, userId, day);
	return await runSiteAction(
		{
			ledgerRef: { id: bucketId, type: "WebPlaytimeDay" },
			now,
			type: "site.playtime.web",
			userId,
		},
		async (ctx) => {
			const { session } = ctx;
			const moved = await WebPlaytimeDayModel.updateOne(
				{
					_id: bucketId,
					lastMinute: { $lt: minute },
					seconds: { $lte: WEB_SECONDS_PER_DAY - WEB_CREDIT_SECONDS },
				},
				{ $inc: { seconds: WEB_CREDIT_SECONDS }, $set: { lastMinute: minute } },
				{ session }
			);
			const weekly = await weeklySeconds(steamId, now, session);
			if (moved.modifiedCount !== 1) {
				const bucket = await WebPlaytimeDayModel.findById(
					bucketId,
					{ lastMinute: 1 },
					{ session }
				).lean<{ lastMinute?: number }>();
				return {
					credited: false,
					granted: [],
					skipped: (bucket?.lastMinute ?? 0) >= minute ? "minute" : "cap",
					weeklySeconds: weekly,
				};
			}
			const granted = await claimWeeklyRewards(ctx, steamId, weekly);
			const name = ctx.profile?.name ?? "";
			for (const tier of granted) {
				for (const item of tier.items) {
					// biome-ignore lint/performance/noAwaitInLoops: one session runs one write at a time
					await queueInGameBroadcast(
						{ chat: announceLine(name, tier.hours, item) },
						session
					);
				}
			}
			return { credited: true, granted, skipped: null, weeklySeconds: weekly };
		}
	);
}
