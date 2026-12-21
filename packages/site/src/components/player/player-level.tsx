"use client";

import { cn } from "@hype/ui/lib/utils";

import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { usePlayerLevel } from "./player-levels";

/**
 * The career level next to a player's name, in the site's one level display.
 * Give it the level when the row's data has it; without one it is read by
 * `steamId`, together with the levels of the other rows (player-levels.ts).
 * A player with no level to show gets nothing.
 *
 * It never shrinks: the name beside it is what gets cut with "…" on a phone.
 * With `drop` (a phone row where the name wins, #766) it is the other way
 * round: it gives up the number, then the badge (`CareerLevelChip`).
 */
export function PlayerLevel({
	className,
	drop = false,
	level,
	rebirths,
	steamId,
}: {
	className?: string;
	drop?: boolean;
	level?: number | null;
	rebirths?: number | null;
	steamId?: string | null;
}) {
	const known = typeof level === "number";
	const read = usePlayerLevel(known ? null : steamId);
	if (known) {
		return (
			<CareerLevelChip
				className={className}
				drop={drop}
				level={level}
				rebirths={rebirths}
				steamId={steamId}
			/>
		);
	}
	if (read === undefined) {
		// The room of a two-digit level, so the row does not move when it comes.
		return (
			<span
				aria-hidden="true"
				className={cn(
					"inline-block h-4 w-8 shrink-0",
					drop && "max-sm:min-w-0 max-sm:shrink",
					className
				)}
			/>
		);
	}
	return read ? (
		<CareerLevelChip
			className={className}
			drop={drop}
			level={read.level}
			rebirths={read.rebirths}
			steamId={steamId}
		/>
	) : null;
}
