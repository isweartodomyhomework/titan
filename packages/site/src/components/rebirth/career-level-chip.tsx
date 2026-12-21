"use client";

import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { BadgeTrigger } from "@/components/badges/badge-trigger";
import { LevelNum } from "@/components/core/num";
import { RebirthMark } from "@/components/rebirth/rebirth-mark";

/*
 * The badge art is its own chunk: the chip sits on every post, comment and
 * list row, so the art must not grow each page's first load. Pages drawn on
 * the server already carry the art in their HTML; a placeholder of the same
 * size holds its place until the chunk is in.
 */
const Badge = dynamic(
	() =>
		import("@/components/progression/level-badge").then((m) => m.LevelBadge),
	{ loading: () => <span className="inline-block h-4 w-[16.5px] shrink-0" /> }
);

/**
 * A player's career level: the rebirth mark, the small level badge and the
 * number. The one level display for authors, members and list rows. A press
 * on the badge opens the badge window on the career badges, on the mark on
 * the rebirth badges (#773); `steamId` and `name` let it show whose they are.
 *
 * `drop` is for a phone row where the name wins (#766): there the chip gives
 * up its room as the row runs out of it, the number first, then the badge.
 * Each goes whole (it wraps to a hidden second line), never cut in half.
 */
export function CareerLevelChip({
	className,
	drop = false,
	level,
	name,
	rebirths,
	steamId,
}: {
	className?: string;
	drop?: boolean;
	level: number;
	name?: string | null;
	rebirths?: number | null;
	steamId?: string | null;
}) {
	const n = Math.max(1, Math.floor(level) || 1);
	const request = { career: n, name, rebirths, steamId };
	return (
		<span
			className={cn(
				"inline-flex shrink-0 items-center gap-1",
				drop && "max-sm:min-w-0 max-sm:shrink max-sm:overflow-hidden",
				className
			)}
		>
			{rebirths && rebirths > 0 ? (
				<BadgeTrigger
					className="inline-flex"
					request={{ ...request, family: "rebirth" }}
				>
					<RebirthMark count={rebirths} />
				</BadgeTrigger>
			) : null}
			<BadgeTrigger
				className={cn(
					"inline-flex items-center gap-1 font-semibold text-muted-foreground text-xs tabular-nums leading-none",
					drop &&
						"max-sm:h-4 max-sm:min-w-0 max-sm:flex-wrap max-sm:overflow-hidden"
				)}
				request={{ ...request, family: "career" }}
			>
				{drop ? (
					// Nothing wide, first on the line: the badge after it can wrap
					// away whole too (the first thing on a line never wraps).
					<span aria-hidden className="-me-1 hidden w-0 max-sm:block" />
				) : null}
				<Badge kind="career" level={n} showNumber={false} size={16} />
				<span aria-hidden>
					<LevelNum value={n} />
				</span>
			</BadgeTrigger>
		</span>
	);
}
