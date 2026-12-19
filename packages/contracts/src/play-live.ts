/**
 * The Play page's live feed (#892): what runs right now, in one read, for
 * the "Live now" cards on titan.tf and the launcher. Each part is null while
 * its event is not running, and the client hides that card.
 *
 *   GET /api/play/live      anyone   the legend, the daily raid, the goal (cached 15 s)
 *   GET /api/play/live/me   user     the viewer's own part in each
 */
import type { CommunityWeek } from "./challenges";
import type { RaidItem } from "./events";
import type { Legend } from "./legends-hunt";

export const PLAY_LIVE_PATH = "/api/play/live";
export const PLAY_LIVE_ME_PATH = "/api/play/live/me";

/** The next legend in line and when it wakes (the next rotation, #871). */
export interface PlayLiveNext {
	name: string;
	numeral: Legend["numeral"];
	/** ISO time it wakes, always in the future. */
	wakesAt: string;
}

/** Today's daily raid (#775's raids, legacy dailyraid.php). */
export interface PlayLiveRaid extends RaidItem {
	/** ISO time it ends: the next raid starts at 00:01 UTC the day after. */
	endsAt: string;
	/** Gems and XP on its servers, times this (the "2X" chip). */
	multiplier: number;
	/** Its servers that are up now. */
	servers: number;
}

/** The community goal of the week, while it runs. */
export interface PlayLiveGoal extends CommunityWeek {
	/** What everyone who helps gets once the goal is met. */
	reward: string;
}

/** `GET /api/play/live`. */
export interface PlayLive {
	/** The awake legend at the front of the hunt (shared health, phase). */
	legend: Legend | null;
	/** The legend after it and when it wakes; null when none waits. */
	next: PlayLiveNext | null;
	raid: PlayLiveRaid | null;
	goal: PlayLiveGoal | null;
}

/** `GET /api/play/live/me`: the signed-in viewer's own part. */
export interface PlayLiveMe {
	/** Damage on the awake legend (0 without any, or with no legend awake). */
	legendDamage: number;
	/** Place on that legend's damage board, null without damage. */
	legendRank: number | null;
	/** Points in this week's community goal (0 without any). */
	goalPoints: number;
	/** Place among the goal's contributors, null at 0 points. */
	goalRank: number | null;
}
