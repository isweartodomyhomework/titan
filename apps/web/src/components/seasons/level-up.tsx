"use client";

import { useEffect } from "react";
import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { LevelNum } from "@/components/core/num";
import { toast } from "@/lib/toast";
import { LevelBadge } from "./level-badge";
import { climbedFrom, type SeenLevel } from "./level-memory";
import { tierFor } from "./season-look";

/**
 * The level-up toast's body: the new level hex is struck in with a burst of
 * confetti behind it. A new metal says so.
 */
export function LevelUpCard({
	level,
	season,
	from,
}: {
	level: number;
	season: number;
	/** The level before, to tell a new metal apart. */
	from?: number;
}) {
	const tier = tierFor(level);
	const newMetal = from !== undefined && tierFor(from).id !== tier.id;
	return (
		<div className="level-up flex w-[var(--width,356px)] items-center gap-4 rounded-2xl border bg-popover p-4 font-sans text-popover-foreground shadow-lg">
			<span className="relative inline-flex">
				<ConfettiBurst count={18} spread={70} />
				<LevelBadge level={level} pop size="md" />
			</span>
			<div className="min-w-0">
				<p className="font-bold">
					Level <LevelNum value={level} />
				</p>
				<p className="text-muted-foreground text-sm">
					{newMetal ? `You're ${tier.name} now. ` : ""}Season {season}
				</p>
			</div>
		</div>
	);
}

/** Shows the level-up toast. */
export function showLevelUp(level: number, season: number, from?: number) {
	toast.custom(
		() => <LevelUpCard from={from} level={level} season={season} />,
		{
			duration: 5000,
			// The card is the whole toast: without this the shared capsule
			// (toast.css) draws its padding, shadow and fuse around it.
			style: { background: "transparent", boxShadow: "none", padding: 0 },
		}
	);
}

const KEY = "titan-season-level";

/**
 * Watches the player's season level and shows the level-up toast when it is
 * higher than this browser last saw it (one toast per climb, the newest
 * level). The first sighting of a player or a season only remembers it.
 * Renders nothing.
 */
export function LevelUpWatch({ level, player, season }: SeenLevel) {
	useEffect(() => {
		try {
			const from = climbedFrom(localStorage.getItem(KEY), {
				level,
				player,
				season,
			});
			localStorage.setItem(KEY, JSON.stringify({ level, player, season }));
			if (from !== null) {
				showLevelUp(level, season, from);
			}
		} catch {
			// Storage is blocked: no level memory, so no toast.
		}
	}, [level, player, season]);
	return null;
}
