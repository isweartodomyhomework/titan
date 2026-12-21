"use client";

import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { InFire } from "./avatar-fire";
import { Flame } from "./flame";

/**
 * Fire behind an avatar for a streak: one flame in the tier's colour that
 * wraps the top of the avatar and rises above it, taller as the streak grows
 * (drawn by flame-renderer.ts). It sizes itself to the avatar it wraps.
 * Nothing for 0 or 1 day. Styles: streak-fire.css. The website's StreakFire
 * (apps/web streak-fire.tsx) passes `onFail` to report a renderer failure.
 */
export function StreakFire({
	days,
	children,
	className,
	onFail,
}: {
	days: number;
	/** No longer used: the fire measures the avatar itself. */
	size?: number;
	children: ReactNode;
	className?: string;
	onFail?: (error: unknown) => void;
}) {
	return (
		<div className={cn("relative inline-flex shrink-0", className)}>
			<Flame days={days} onFail={onFail} />
			<div className="relative z-10">
				<InFire value={true}>{children}</InFire>
			</div>
		</div>
	);
}
