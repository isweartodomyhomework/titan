import { fullNumber } from "@hype/contracts/number-format";

import { fightHealthPercent } from "./legends-fight";

/**
 * A legend's one shared health pool as a bar, with "1,181,306 of 5,000,000"
 * and the share left under it. The same bar on the home boss widget, the
 * Play page's Legend of the day card (#892) and the launcher, so they never
 * drift apart.
 */
export function LegendHealthBar({
	className,
	health,
	maxHealth,
	name,
}: {
	className?: string;
	/** Pool left (below 0 reads as 0). */
	health: number;
	maxHealth: number;
	/** The legend's name, for the bar's accessible label. */
	name: string;
}) {
	const left = Math.max(0, health);
	const percent = fightHealthPercent(left, maxHealth);
	return (
		<div className={className}>
			<div
				aria-label={`${name}: health left`}
				aria-valuemax={maxHealth}
				aria-valuemin={0}
				aria-valuenow={Math.min(left, maxHealth)}
				aria-valuetext={`${percent}% health left`}
				className="h-2.5 overflow-hidden rounded-full bg-foreground/10"
				role="progressbar"
			>
				<span
					className="block h-full rounded-full bg-destructive transition-[width] duration-500"
					style={{ width: `${percent}%` }}
				/>
			</div>
			<p className="mt-1 flex justify-between gap-2 text-muted-foreground text-xs tabular-nums">
				<span className="truncate">
					{fullNumber(left)} of {fullNumber(maxHealth)}
				</span>
				<b className="text-foreground">{percent}%</b>
			</p>
		</div>
	);
}
