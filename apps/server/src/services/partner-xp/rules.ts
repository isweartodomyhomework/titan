// What one partner report line is worth (titantf/titan#1146), before the
// tier share and the hourly caps (./report.ts). Pure, no database.
//
// The rates are titan's own (ECONOMY_XP_BASE, and 85 XP per 5 minutes played
// as on titan's servers), never the plugin's: a report only says how often
// something happened. Each counter is clamped to what a window of that length
// can hold (`PER_MINUTE`, plus a small burst), the play time to the window,
// and the Mann vs. Machine counters count only on MvM maps.
import {
	PARTNER_COUNTERS,
	type PartnerCounter,
	type PartnerPlayerLine,
	type PartnerReport,
} from "@hype/contracts/partner-xp";
import { ECONOMY_XP_BASE } from "@hype/game-contract";

/** 85 XP per 300 s on a team (Time Played on titan's servers). */
const TIME_XP_PER_SECOND = 85 / 300;
/** Clock slack between the plugin's window and its per-player seconds. */
const SECONDS_SLACK = 10;
/** Events allowed above the per-minute rate (a short window, a big round). */
const BURST = 3;

const MVM_ONLY = new Set<PartnerCounter>([
	"giantKill",
	"missionCompleted",
	"robotKill",
	"tankDestroyed",
	"waveCompleted",
]);

/** Most of each counter per minute of the window (titan's own plausibility caps). */
const PER_MINUTE = {
	assist: 30,
	giantKill: 20,
	kill: 30,
	missionCompleted: 0,
	robotKill: 300,
	roundComplete: 2,
	roundWon: 2,
	tankDestroyed: 3,
	waveCompleted: 2,
} as const satisfies Record<PartnerCounter, number>;

/** A mission is a whole MvM run: at most one per report. */
const PER_REPORT_MAX: Partial<Record<PartnerCounter, number>> = {
	missionCompleted: 1,
};

type Window = Pick<PartnerReport, "at" | "from" | "mvm">;

/** Seconds the report's window covers (0 when it is backwards). */
export const windowSeconds = (report: Pick<PartnerReport, "at" | "from">) =>
	Math.max(0, report.at - report.from);

/** How many of `counter` count for this line. */
export function countedOf(
	line: PartnerPlayerLine,
	counter: PartnerCounter,
	report: Window
): number {
	if (MVM_ONLY.has(counter) && report.mvm !== true) {
		return 0;
	}
	const minutes = windowSeconds(report) / 60;
	const cap =
		PER_REPORT_MAX[counter] ??
		Math.floor(minutes * PER_MINUTE[counter]) + BURST;
	return Math.min(line[counter] ?? 0, cap);
}

/** Base XP of one line (whole XP, before the tier share and caps). */
export function baseXpOf(line: PartnerPlayerLine, report: Window): number {
	const seconds = Math.min(line.seconds, windowSeconds(report) + SECONDS_SLACK);
	let xp = seconds * TIME_XP_PER_SECOND;
	for (const counter of PARTNER_COUNTERS) {
		xp += countedOf(line, counter, report) * ECONOMY_XP_BASE[counter];
	}
	return Math.floor(xp);
}

/** The tier's share of `base`, whole XP. */
export const shareOf = (base: number, pct: number): number =>
	Math.floor((base * pct) / 100);
