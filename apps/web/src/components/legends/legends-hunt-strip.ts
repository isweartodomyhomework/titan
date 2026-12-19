// The words on the hunt strip (legends-banner.tsx) while Defeat the 7 Legends
// is on: how many are beaten, and who is the target, awake or wakes next. The
// target is the same pick as the boss page and the home boss card
// (legends-stage.ts), so the strip never names another legend than they do.
// The strip shows on the home page and the contracts page as plain server
// text with no script, so the time is relative ("in 14 h") rather than a clock.
import {
	LEGEND_COUNT,
	type Legend,
	type LegendsHunt,
} from "@hype/contracts/legends-hunt";

import { stageLegend } from "./legends-stage";

export interface HuntStripWords {
	/** The link text on wide strips. */
	go: string;
	/** The small line: the hunt and its count. */
	kicker: string;
	/** The big line: the legend to fight now or next. */
	name: string;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** "in 40 min", "in 14 h", "in 3 days"; "any moment" once due. */
export function wakesIn(wakesAt: string, nowMs: number): string {
	const left = Date.parse(wakesAt) - nowMs;
	if (!Number.isFinite(left) || left <= MINUTE) {
		return "any moment";
	}
	if (left < HOUR) {
		return `in ${Math.ceil(left / MINUTE)} min`;
	}
	if (left < 48 * HOUR) {
		return `in ${Math.round(left / HOUR)} h`;
	}
	return `in ${Math.round(left / (24 * HOUR))} days`;
}

/** The slot of the legend every hit goes to at `nowMs`, or null. */
export function huntTargetSlot(
	hunt: LegendsHunt,
	nowMs: number
): number | null {
	const pick = stageLegend(hunt.legends, new Date(nowMs));
	return pick?.state === "target" ? pick.legend.slot : null;
}

const byWake = (a: Legend, b: Legend) =>
	Date.parse(a.wakesAt) - Date.parse(b.wakesAt) || a.slot - b.slot;

/** The strip's words for an open hunt at `nowMs`. */
export function huntStripWords(
	hunt: LegendsHunt,
	nowMs: number
): HuntStripWords {
	const beaten = hunt.legends.filter((l) => l.status === "beaten").length;
	const count = `${beaten} of ${LEGEND_COUNT} beaten`;
	if (hunt.allBeaten) {
		return {
			go: "See the hall",
			kicker: "Return of the Legends",
			name: "All seven legends beaten",
		};
	}
	const awake = hunt.legends.filter((l) => l.status === "awake").sort(byWake);
	const target = huntTargetSlot(hunt, nowMs);
	const targetLegend = hunt.legends.find((l) => l.slot === target);
	if (targetLegend) {
		return {
			go: "Join the fight",
			kicker: `Legend hunt · ${count}`,
			name: `${targetLegend.name} is the target`,
		};
	}
	if (awake[0]) {
		return {
			go: "Join the fight",
			kicker: `Legend hunt · ${count}`,
			name:
				awake.length > 1
					? `${awake[0].name} and ${awake.length - 1} more are awake`
					: `${awake[0].name} is awake`,
		};
	}
	const next = hunt.legends.filter((l) => l.status === "asleep").sort(byWake);
	if (next[0]) {
		return {
			go: "See the hunt",
			kicker: `Legend hunt · ${count}`,
			name: `${next[0].name} wakes ${wakesIn(next[0].wakesAt, nowMs)}`,
		};
	}
	return { go: "See the hunt", kicker: "Return of the Legends", name: count };
}
