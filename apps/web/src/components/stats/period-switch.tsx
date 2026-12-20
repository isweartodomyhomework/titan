import type { PlaytimePeriod } from "@hype/contracts/stats";

import { ScopeChip } from "./board-scope-bar";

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

/**
 * This week / All time above the Time played board. Each choice is a link,
 * so a period is shareable and rendered on the server. Two short chips: one
 * line on a phone too.
 */
export function PeriodSwitch({
	basePath,
	period,
}: {
	basePath: string;
	period: PlaytimePeriod;
}) {
	return (
		<nav aria-label="Period" className="mb-4 flex gap-2">
			{PLAYTIME_PERIODS.map((p) => (
				<ScopeChip
					active={p.value === period}
					href={playtimeHref(basePath, p.value)}
					key={p.value}
				>
					{p.label}
				</ScopeChip>
			))}
		</nav>
	);
}
