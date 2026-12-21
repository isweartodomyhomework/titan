// Weekly playtime rewards on the site (#1206): what the Dailies card shows
// for each 10/25/50 h tier, and the wording of a tier granted on the site.
import type {
	WeeklyPlaytimeTier,
	WeeklyRewardGranted,
} from "@hype/contracts/progression";

export interface TierProgress {
	/** 0..100 for the bar. */
	percent: number;
	/** "4.2 / 10 h", or "10 / 10 h" once reached. */
	text: string;
}

const oneDecimal = (n: number) => String(Math.floor(n * 10) / 10);

/** How far the weekly hours are toward one tier. */
export function tierProgress(
	tier: Pick<WeeklyPlaytimeTier, "claimed" | "hours">,
	weeklyHours: number
): TierProgress {
	const hours = tier.claimed
		? tier.hours
		: Math.min(Math.max(weeklyHours, 0), tier.hours);
	return {
		percent: tier.hours > 0 ? Math.round((hours / tier.hours) * 100) : 0,
		text: `${oneDecimal(hours)} / ${tier.hours} h`,
	};
}

/** One item of a tier as a line: "2x Supply Drop Fragment". */
export const itemLine = (item: { name: string; qty: number }): string =>
	item.qty > 1 ? `${item.qty}x ${item.name}` : item.name;

/** Toast text for tiers the site heartbeat granted. */
export function grantedToast(granted: readonly WeeklyRewardGranted[]): {
	description: string;
	title: string;
} {
	const top = granted.reduce(
		(best, tier) => (tier.hours > best ? tier.hours : best),
		0
	);
	return {
		description: granted.map((tier) => tier.label).join(" + "),
		title:
			granted.length > 1
				? "Weekly playtime rewards"
				: `Weekly playtime reward: ${top} hours this week`,
	};
}

/* ------------------------------ active-time beat ----------------------------- */

/** The site asks this often; the server credits at most one minute a minute. */
export const ACTIVE_BEAT_MS = 30_000;
/** Another tab of this browser beat this recently: skip (localStorage). */
export const ACTIVE_BEAT_GAP_MS = 25_000;
export const ACTIVE_BEAT_KEY = "hype.activeTime.lastBeat";
/** No pointer, key, wheel or scroll for this long: the player is away. */
export const IDLE_AFTER_MS = 3 * 60_000;

/** Whether this tab counts as active time now: visible and used lately. */
export function isActiveNow(input: {
	hidden: boolean;
	lastInputAt: number;
	now: number;
}): boolean {
	return !input.hidden && input.now - input.lastInputAt < IDLE_AFTER_MS;
}
