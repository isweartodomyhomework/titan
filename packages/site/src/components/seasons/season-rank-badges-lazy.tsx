"use client";

// The rank badges show nothing until the player's seasons answer, and most
// players have none: the medal art loads as its own chunk then, not with the
// profile's first load.

import dynamic from "next/dynamic";

export const SeasonRankBadgesLazy = dynamic(
	() => import("./season-rank-badges").then((m) => m.SeasonRankBadges),
	{ loading: () => null, ssr: false }
);
