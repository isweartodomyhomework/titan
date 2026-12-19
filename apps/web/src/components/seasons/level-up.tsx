"use client";

import { ToastCard } from "@hype/ui/components/toast-card";
import { useEffect } from "react";
import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { LevelNum } from "@/components/core/num";
import { tierFor } from "@/components/seasons/season-look";
import { toast } from "@/lib/toast";
import { LevelBadge } from "./level-badge";
import { climbedFrom, type SeenLevel } from "./level-memory";

/**
 * The level-up toast: the shared titan toast with the new level hex struck
 * in as its badge and a burst of confetti behind it. A new metal says so.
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
		<ToastCard
			art
			badge={
				<>
					<ConfettiBurst count={18} spread={70} />
					<LevelBadge level={level} pop size="md" />
				</>
			}
			description={`${newMetal ? `You're ${tier.name} now. ` : ""}Season ${season}`}
			title={
				<>
					Level <LevelNum value={level} />
				</>
			}
			tone="success"
		/>
	);
}

/** Shows the level-up toast. */
export function showLevelUp(level: number, season: number, from?: number) {
	toast.custom(
		() => <LevelUpCard from={from} level={level} season={season} />,
		{ duration: 5000 }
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
