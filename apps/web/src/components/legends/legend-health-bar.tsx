import { fullNumber } from "@hype/contracts/number-format";
import { cn } from "@hype/ui/lib/utils";

import { fightHealthPercent } from "./legends-fight";

/**
 * A legend's shared health pool as one slim bar for cards (#861, the home
 * panel's Boss fight; the Play page's cards, #892): the red fill, then
 * "1,133,791 of 5,000,000" and the bold percent under it. The fill slides
 * to its new width on each live read, and stays still with reduced motion.
 */
export function LegendHealthBar({
	className,
	health,
	maxHealth,
	name,
}: {
	className?: string;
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
				className="h-3 overflow-hidden rounded-full bg-foreground/10"
				role="progressbar"
			>
				<span
					className={cn(
						"block h-full rounded-full bg-destructive",
						"transition-[width] duration-500 motion-reduce:transition-none"
					)}
					style={{ width: `${percent}%` }}
				/>
			</div>
			<p className="mt-1 flex justify-between gap-3 text-muted-foreground text-xs">
				<span className="tabular-nums">
					{fullNumber(left)} of {fullNumber(maxHealth)}
				</span>
				<b className="text-foreground tabular-nums">{percent}%</b>
			</p>
		</div>
	);
}
