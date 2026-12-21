import { cn } from "@hype/ui/lib/utils";

import { Num } from "@/components/core/num";

/** Share of the way from `from` to `to` (0 to 1). */
export function shareOf(value: number, from: number, to: number): number {
	if (to <= from) {
		return 1;
	}
	return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

/**
 * A thin bar with the numbers under it: XP toward the next level, or XP
 * today toward the daily cap (`label` says which).
 */
export function LevelBar({
	className,
	from = 0,
	label,
	to,
	tone = "brand",
	xp,
}: {
	className?: string;
	/** Where the bar starts (the current level's first XP). */
	from?: number;
	label?: string;
	to: number;
	tone?: "brand" | "warning";
	xp: number;
}) {
	const share = shareOf(xp, from, to);
	const left = Math.max(0, to - xp);
	return (
		<div className={cn("min-w-0 space-y-1", className)}>
			<div
				aria-label={label}
				aria-valuemax={to}
				aria-valuemin={from}
				aria-valuenow={Math.min(xp, to)}
				className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
				role="progressbar"
			>
				<div
					className={cn(
						"h-full rounded-full transition-[width]",
						tone === "brand" ? "bg-brand" : "bg-warning"
					)}
					style={{ width: `${share * 100}%` }}
				/>
			</div>
			<p className="flex justify-between gap-2 text-muted-foreground text-xs tabular-nums">
				<span>
					<Num value={Math.max(0, xp - from)} /> / <Num value={to - from} />
				</span>
				<span>
					{left > 0 ? (
						<>
							<Num value={left} /> to go
						</>
					) : (
						"Reached"
					)}
				</span>
			</p>
		</div>
	);
}
