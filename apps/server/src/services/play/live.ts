// The Play page's live feed (#892): the awake legend, today's daily raid and
// the community goal in one read, for the "Live now" cards on titan.tf and
// in the launcher (contract: packages/contracts/src/play-live.ts). Each part
// is null while its event is not running; a feature behind a flag that is
// off counts as not running.
import type { CommunityWeek } from "@hype/contracts/challenges";
import type { RaidItem } from "@hype/contracts/events";
import {
	frontLegend,
	type LegendsHunt,
	type LegendsMe,
	nextLegend,
} from "@hype/contracts/legends-hunt";
import type {
	PlayLive,
	PlayLiveMe,
	PlayLiveNext,
} from "@hype/contracts/play-live";
import type { mongoose } from "@hype/db";

import { communityPartOf, currentCommunityWeek } from "../challenges/community";
import { isFlagEnabled } from "../core/flags";
import { currentRaid } from "../events/reports";
import { daySlot } from "../events/schedule";
import { publicHunt, viewerLegends } from "../legends/read";
import { getServerViews } from "../servers/live";

const DAY_MS = 86_400_000;
/** Daily raids start at 00:01 UTC (the daily raid job). */
const RAID_START_MS = 60_000;
/** Raid servers pay double gems and XP. */
export const RAID_MULTIPLIER = 2;
/** The goal's reward (store item 2518, services/challenges/community.ts). */
export const GOAL_REWARD = "Legendary chest";
/** One build of the public feed serves every reader for this long. */
const MEMO_MS = 10_000;

/** When a raid ends: the next one starts at 00:01 UTC the day after. */
export function raidEndsAt(raid: Pick<RaidItem, "day">): Date {
	return new Date(Date.parse(`${raid.day}T00:00:00Z`) + DAY_MS + RAID_START_MS);
}

/** The legend part: the awake one at the front, and who wakes next. */
export function legendPart(
	hunt: LegendsHunt | null,
	now: Date
): Pick<PlayLive, "legend" | "next"> {
	if (!hunt?.open) {
		return { legend: null, next: null };
	}
	const front = frontLegend(hunt.legends);
	const legend = front?.status === "awake" ? front : null;
	const after = nextLegend(hunt.legends);
	const wakes = after ? Date.parse(after.wakesAt) : Number.NaN;
	const next: PlayLiveNext | null =
		after && Number.isFinite(wakes) && wakes > now.getTime()
			? { name: after.name, numeral: after.numeral, wakesAt: after.wakesAt }
			: null;
	return { legend, next };
}

/** Today's raid only: a raid of an earlier day (the job missed) is over. */
export function raidPart(
	raid: RaidItem | null,
	servers: number,
	now: Date
): PlayLive["raid"] {
	if (!raid || raid.day !== daySlot(now)) {
		return null;
	}
	const endsAt = raidEndsAt(raid);
	if (Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= now.getTime()) {
		return null;
	}
	return {
		...raid,
		endsAt: endsAt.toISOString(),
		multiplier: RAID_MULTIPLIER,
		servers,
	};
}

/** The goal while it runs: active and not past its end. */
export function goalPart(
	week: CommunityWeek | null,
	now: Date
): PlayLive["goal"] {
	if (week?.status !== "active") {
		return null;
	}
	const ends = Date.parse(week.expiresAt);
	if (Number.isFinite(ends) && ends <= now.getTime()) {
		return null;
	}
	return { ...week, reward: GOAL_REWARD };
}

async function readRaid(): Promise<{
	raid: RaidItem | null;
	servers: number;
}> {
	const doc = await currentRaid();
	if (!doc?.gamemode) {
		return { raid: null, servers: 0 };
	}
	const { views } = await getServerViews(Date.now(), false);
	return {
		raid: {
			day: doc.day,
			gamemode: doc.gamemode,
			id: String(doc._id),
			startedAt: doc.startedAt.toISOString(),
		},
		servers: views.filter((v) => v.live && v.dailyRaid).length,
	};
}

async function buildPlayLive(now: Date): Promise<PlayLive> {
	const [huntOn, goalsOn] = await Promise.all([
		isFlagEnabled("legendsHunt"),
		isFlagEnabled("challenges"),
	]);
	const [hunt, raid, week] = await Promise.all([
		huntOn ? publicHunt(now) : null,
		readRaid(),
		goalsOn ? currentCommunityWeek(now) : null,
	]);
	return {
		...legendPart(hunt, now),
		goal: goalPart(week, now),
		raid: raidPart(raid.raid, raid.servers, now),
	};
}

let memo: { at: number; feed: Promise<PlayLive> } | null = null;

/** `GET /api/play/live`: built at most once every 10 s for everyone. */
export function playLive(now = new Date()): Promise<PlayLive> {
	if (memo && now.getTime() - memo.at < MEMO_MS) {
		return memo.feed;
	}
	const feed = buildPlayLive(now);
	memo = { at: now.getTime(), feed };
	// A failed build is not kept: the next reader tries again.
	feed.catch(() => {
		if (memo?.feed === feed) {
			memo = null;
		}
	});
	return feed;
}

/** The viewer's own part, from the legend board and the goal's points. */
export function mePart(
	feed: Pick<PlayLive, "goal" | "legend">,
	legends: LegendsMe | null,
	goal: { points: number; rank: number | null } | null
): PlayLiveMe {
	const slot = feed.legend?.slot;
	const mine =
		slot === undefined
			? undefined
			: legends?.legends.find((row) => row.slot === slot);
	return {
		goalPoints: feed.goal ? Math.max(0, goal?.points ?? 0) : 0,
		goalRank: feed.goal ? (goal?.rank ?? null) : null,
		legendDamage: Math.max(0, mine?.damage ?? 0),
		legendRank: mine?.rank ?? null,
	};
}

/** `GET /api/play/live/me`: the signed-in viewer's part in each. */
export async function playLiveMe(viewer: {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}): Promise<PlayLiveMe> {
	const feed = await playLive();
	const [legends, goal] = await Promise.all([
		feed.legend ? viewerLegends(viewer) : null,
		feed.goal ? communityPartOf(feed.goal.id, viewer.steamId) : null,
	]);
	return mePart(feed, legends, goal);
}
