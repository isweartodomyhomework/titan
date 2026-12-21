import { cn } from "@hype/ui/lib/utils";

import type { Segment } from "./campaign-model";

/**
 * A campaign's bar: one segment per step, green once done, the step counting
 * now filled partway in titan blue, the rest a tint. `thin` for the list.
 */
export function SegmentBar({
	segments,
	label,
	thin = false,
	className,
}: {
	segments: readonly Segment[];
	/** Read out instead of the segments: "3 of 8 steps done". */
	label: string;
	thin?: boolean;
	className?: string;
}) {
	return (
		<span
			aria-label={label}
			className={cn("flex min-w-0", thin ? "gap-0.5" : "gap-[3px]", className)}
			role="img"
		>
			{segments.map((s) => (
				<span
					className={cn(
						"block min-w-0 flex-1 overflow-hidden rounded-full",
						thin ? "h-1" : "h-2",
						s.done && "bg-success",
						!s.done && s.share !== null && "bg-brand/20",
						!s.done && s.share === null && "bg-tint-strong"
					)}
					key={s.id}
				>
					{s.share !== null && !s.done ? (
						<span
							className="block h-full rounded-full bg-brand transition-[width] duration-500 ease-out motion-reduce:transition-none"
							style={{ width: `${Math.round(Math.min(1, s.share) * 100)}%` }}
						/>
					) : null}
				</span>
			))}
		</span>
	);
}
