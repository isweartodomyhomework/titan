// Secret Santa copy helpers. The schedule is fixed in UTC, so its times are
// written in UTC with the label (never in the viewer's zone).

import type { SantaEventView } from "@hype/contracts/secret-santa";

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const;

const two = (n: number) => String(n).padStart(2, "0");

/** "11 Dec". */
export function utcDay(iso: string): string {
	const d = new Date(iso);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ""}`;
}

/** "11 Dec, 00:00 UTC". */
export function utcStamp(iso: string): string {
	const d = new Date(iso);
	return `${utcDay(iso)}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())} UTC`;
}

/** "11 Dec 2029". */
export function utcDate(iso: string): string {
	return `${utcDay(iso)} ${new Date(iso).getUTCFullYear()}`;
}

export interface Countdown {
	days: number;
	hours: number;
	minutes: number;
	seconds: number;
}

export function countdownTo(iso: string, nowMs: number): Countdown {
	const left = Math.max(0, Math.floor((Date.parse(iso) - nowMs) / 1000));
	return {
		days: Math.floor(left / 86_400),
		hours: Math.floor((left % 86_400) / 3600),
		minutes: Math.floor((left % 3600) / 60),
		seconds: left % 60,
	};
}

/** "3 d 4 h", "4 h 12 min", "12 min", "under a minute". */
export function countdownText(c: Countdown): string {
	if (c.days > 0) {
		return `${c.days} d ${c.hours} h`;
	}
	if (c.hours > 0) {
		return `${c.hours} h ${c.minutes} min`;
	}
	return c.minutes > 0 ? `${c.minutes} min` : "under a minute";
}

/** The next moment that matters at this stage, and what happens then. */
export function nextMoment(
	event: SantaEventView
): { at: string; label: string } | null {
	const s = event.schedule;
	switch (event.stage) {
		case "upcoming":
			return { at: s.signupOpensAt, label: "Joining opens in" };
		case "join":
			return { at: s.signupClosesAt, label: "Joining closes in" };
		case "waiting":
			return { at: s.opensAt, label: "Gifts open in" };
		case "open":
			return { at: s.deliverAt, label: "Unopened gifts are delivered in" };
		default:
			return null;
	}
}
