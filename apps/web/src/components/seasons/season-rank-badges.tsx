"use client";

import type { PlayerSeasonsResponse } from "@hype/contracts/progression";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";

import { api } from "@/lib/api-client";

import { SeasonRankBadge, seasonRankLabel } from "./season-rank-badge";

/** Badges next to a name; the rest are on the Seasons page. */
const SHOWN = 3;
/** Places change once a month: a profile opened again reuses the answer. */
const STALE_MS = 5 * 60_000;

/**
 * The places a player was paid for in the top 100 of past seasons, newest
 * first, as rank badges next to their name. Each links to that season's
 * final standings. Shows nothing until the read answers, or when the player
 * never finished in the top 100 (or keeps the profile private).
 */
export function SeasonRankBadges({
	badgeClassName = "h-11 w-auto",
	steamId,
}: {
	/** The badges' size: smaller in the profile card (#808). */
	badgeClassName?: string;
	steamId: string;
}) {
	const seasons = useQuery({
		queryFn: () =>
			api.get<PlayerSeasonsResponse>(
				`/api/progression/seasons/players/${encodeURIComponent(steamId)}`
			),
		queryKey: ["progression", "seasons", "players", steamId],
		retry: false,
		staleTime: STALE_MS,
	});
	const ranks = seasons.data?.ranks.slice(0, SHOWN) ?? [];
	if (ranks.length === 0) {
		return null;
	}
	return (
		<span className="inline-flex items-center gap-1">
			{ranks.map((r) => (
				<Link
					aria-label={seasonRankLabel(r.rank, r.season)}
					className="inline-flex rounded-sm outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-ring"
					href={`/leaderboards/seasons?season=${r.season.number}` as Route}
					key={r.season.number}
					title={seasonRankLabel(r.rank, r.season)}
				>
					<SeasonRankBadge
						className={badgeClassName}
						rank={r.rank}
						season={r.season}
						size="sm"
					/>
				</Link>
			))}
		</span>
	);
}
