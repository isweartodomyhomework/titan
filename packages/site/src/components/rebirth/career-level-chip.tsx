"use client";

import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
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
 * number. The one level display for authors, members and list rows.
 */
export function CareerLevelChip({
	className,
	level,
	rebirths,
}: {
	className?: string;
	level: number;
	rebirths?: number | null;
}) {
	const n = Math.max(1, Math.floor(level) || 1);
	return (
		<span className={cn("inline-flex shrink-0 items-center gap-1", className)}>
			<RebirthMark count={rebirths} />
			<span className="inline-flex items-center gap-1 font-semibold text-muted-foreground text-xs tabular-nums leading-none">
				<Badge kind="career" level={n} showNumber={false} size={16} />
				<span aria-hidden>
					<LevelNum value={n} />
				</span>
			</span>
		</span>
	);
}
