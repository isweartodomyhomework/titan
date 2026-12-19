// The Play page's "Live now" row (#892): Legend of the day, Daily raid and
// Community goal, each only while its event runs. Pure, so the hide rules,
// the grid and the times are tested without a page (live-now-model.test.ts).
// The launcher's Home row follows the same rules.
import type {
	CommunityOverview,
	CommunityWeek,
} from "@hype/contracts/challenges";
import type { RaidItem, RaidsResponse } from "@hype/contracts/events";
import {
	frontLegend,
	type Legend,
	type LegendsHunt,
} from "@hype/contracts/legends-hunt";

import { bestRow, type Row } from "../browser-model";
import { isOnline } from "../server-status";

export const RAIDS_PATH = "/api/events/raids";
export const COMMUNITY_PATH = "/api/challenges/community";

/** The three public reads the row is drawn from (null: none, or not read). */
export interface LiveNowFeeds {
	/** GET /api/challenges/community. */
	community: CommunityOverview | null;
	/** GET /api/legends, through the hunt gate (null while the hunt is off). */
	hunt: LegendsHunt | null;
	/** GET /api/events/raids. */
	raids: RaidsResponse | null;
}

/** What each card shows; null hides that card. */
export interface LiveNowCards {
	/** The community week, only while it is active. */
	goal: CommunityWeek | null;
	/** The awake legend at the front of the hunt. */
	legend: Legend | null;
	/** Today's daily raid. */
	raid: RaidItem | null;
}

/**
 * The hide rules: no awake legend, no legend card; no current raid, no raid
 * card; no community week or one that is not active, no goal card.
 */
export function liveNowCards(feeds: LiveNowFeeds): LiveNowCards {
	const front = feeds.hunt ? frontLegend(feeds.hunt.legends) : null;
	const week = feeds.community?.current ?? null;
	return {
		goal: week?.status === "active" ? week : null,
		legend: front?.status === "awake" ? front : null,
		raid: feeds.raids?.current ?? null,
	};
}

/** How many cards are live (0 hides the whole row, with no gap). */
export const liveNowCount = (cards: LiveNowCards): number =>
	[cards.legend, cards.raid, cards.goal].filter((card) => card !== null).length;

/**
 * The row's grid: three cards put the wider legend card first on a desktop
 * and over the other two on a tablet; two share the width; one takes it all.
 * Always one column on a phone.
 */
export function liveNowGrid(count: number): {
	grid: string;
	legendSpan: string;
} {
	if (count >= 3) {
		return {
			grid: "grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr]",
			legendSpan: "sm:col-span-2 lg:col-span-1",
		};
	}
	if (count === 2) {
		return { grid: "grid gap-3 sm:grid-cols-2", legendSpan: "" };
	}
	return { grid: "grid gap-3", legendSpan: "" };
}

const DAY_MS = 86_400_000;
/** Daily raids start at 00:01 UTC (apps/server daily raid job). */
const RAID_START_MS = 60_000;

/** When today's raid ends: the next raid starts at 00:01 UTC the day after. */
export function raidEndsAt(raid: Pick<RaidItem, "day" | "startedAt">): number {
	let day = Date.parse(`${raid.day}T00:00:00Z`);
	if (Number.isNaN(day)) {
		const started = Date.parse(raid.startedAt);
		day = Number.isNaN(started) ? Number.NaN : started - (started % DAY_MS);
	}
	return day + DAY_MS + RAID_START_MS;
}

/**
 * Time left in plain words: "3 d 14 h", "14 h 39 min", "5 min". Null once it
 * has passed or is unknown, so the line leaves it out (never "soon").
 */
export function timeLeft(ms: number): string | null {
	if (!Number.isFinite(ms) || ms <= 0) {
		return null;
	}
	const minutes = Math.ceil(ms / 60_000);
	const days = Math.floor(minutes / 1440);
	const hours = Math.floor((minutes % 1440) / 60);
	const mins = minutes % 60;
	if (days > 0) {
		return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
	}
	if (hours > 0) {
		return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
	}
	return `${mins} min`;
}

/** Robot servers, where legends spawn (titan-legends.sp: mvm_ maps). */
const legendServer = (row: Row): boolean =>
	isOnline(row) && (row.server.state?.map ?? "").startsWith("mvm_");

/** The best online server to fight the legend on, or null. */
export const legendJoinRow = (rows: readonly Row[]): Row | null =>
	bestRow(rows.filter(legendServer));

/** Online servers running today's daily raid. */
export const raidRows = (rows: readonly Row[]): Row[] =>
	rows.filter((row) => isOnline(row) && Boolean(row.server.dailyRaid));
