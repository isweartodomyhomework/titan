import type { PlaytimePeriod } from "@hype/contracts/stats";

import { ScopeChip } from "./board-scope-bar";
import { PLAYTIME_PERIODS, playtimeHref } from "./period";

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
