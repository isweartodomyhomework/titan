import type { PlaytimePeriod } from "@hype/contracts/stats";

/** The Time played board's periods, in the order of the switch. */
export const PLAYTIME_PERIODS: { label: string; value: PlaytimePeriod }[] = [
	{ label: "This week", value: "week" },
	{ label: "All time", value: "all" },
];

/** `?period=` of the Time played page: this week unless it asks for all time. */
export const playtimePeriodOf = (value: string): PlaytimePeriod =>
	value === "all" ? "all" : "week";

/** The link of a period (this week is the plain page). */
export const playtimeHref = (basePath: string, period: PlaytimePeriod) =>
	period === "week" ? basePath : `${basePath}?period=${period}`;
