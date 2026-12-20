"use client";

import dynamic from "next/dynamic";

/*
 * The home page's small cards, each in a chunk of its own: `/` serves the
 * landing page and the timeline, so whatever they import is first-load JS for
 * everyone (bundle budget). All six draw nothing until their data is in.
 */

export const DailyCard = dynamic(() =>
	import("./daily-card").then((m) => m.DailyCard)
);

export const PlusUpsell = dynamic(() =>
	import("./plus-upsell").then((m) => m.PlusUpsell)
);

export const RebirthReadyCard = dynamic(() =>
	import("@/components/rebirth/rebirth-ready-card").then(
		(m) => m.RebirthReadyCard
	)
);

export const SantaRailCard = dynamic(() =>
	import("@/components/secret-santa/santa-rail-card").then(
		(m) => m.SantaRailCard
	)
);

export const SeasonRailCard = dynamic(() =>
	import("@/components/seasons/season-rail-card").then((m) => m.SeasonRailCard)
);

export const TitleHoldersCard = dynamic(() =>
	import("@/components/titles/title-holders-card").then(
		(m) => m.TitleHoldersCard
	)
);
