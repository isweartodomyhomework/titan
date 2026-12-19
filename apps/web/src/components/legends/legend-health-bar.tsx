import { legendHealthPercent } from "@hype/contracts/legends-hunt";
import { fullNumber } from "@hype/contracts/number-format";

/**
 * A legend's one shared health pool as a bar, with "1,181,306 of 5,000,000"
 * and the share left under it. The same bar on the home boss widget (#861),
 * the Play page's Legend of the day card (#892) and the launcher, so they
 * never drift apart. The fill slides to its new width on each live read and
 * stays still with reduced motion.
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
	const percent = legendHealthPercent(left, maxHealth);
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
					className="block h-full rounded-full bg-destructive transition-[width] duration-500 motion-reduce:transition-none"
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
