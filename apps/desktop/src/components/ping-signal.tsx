import { cn } from "cn";

import type { PingValue } from "../lib/pings";
import { pingLook } from "../lib/pings";

const BARS = [1, 2, 3, 4] as const;
const HEIGHTS = ["h-1.5", "h-2", "h-2.5", "h-3"] as const;
const TONES = {
	1: "bg-destructive",
	2: "bg-accent-yellow",
	3: "bg-brand",
	4: "bg-brand",
} as const;

/** What the reading says, for the tooltip and screen readers. */
export function pingWords(ms: PingValue): string {
	if (ms === undefined) {
		return "Timing your connection to this server";
	}
	if (ms === null) {
		return "This server did not answer a ping from your PC";
	}
	const look = pingLook(ms);
	return `${look.label}: ${ms} ms from your PC. ${look.note}`;
}

/**
 * A server's ping from this PC (#942): signal bars in the website's grades and
 * the milliseconds. Pulsing bars while the first ping runs, "No reply" when
 * the server did not answer.
 */
export function PingSignal({
	className,
	ms,
}: {
	className?: string;
	ms: PingValue;
}) {
	const lit = typeof ms === "number" ? pingLook(ms).bars : 0;
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 text-xs tabular-nums",
				className
			)}
			data-part="server-ping"
			title={pingWords(ms)}
		>
			<span
				aria-hidden="true"
				className={cn(
					"flex h-3 items-end gap-0.5",
					ms === undefined && "animate-pulse"
				)}
			>
				{BARS.map((bar) => (
					<span
						className={cn(
							"w-[3px] rounded-full",
							HEIGHTS[bar - 1],
							bar <= lit ? TONES[lit as 1 | 2 | 3 | 4] : "bg-tint-strong"
						)}
						key={bar}
					/>
				))}
			</span>
			<span className="sr-only">{pingWords(ms)}</span>
			{typeof ms === "number" ? (
				<span aria-hidden="true">
					<span className="font-semibold text-foreground">{ms}</span>
					<span className="text-muted-foreground"> ms</span>
				</span>
			) : null}
			{ms === null ? (
				<span aria-hidden="true" className="text-muted-foreground">
					No reply
				</span>
			) : null}
		</span>
	);
}
