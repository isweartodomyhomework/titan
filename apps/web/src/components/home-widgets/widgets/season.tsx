"use client";

import { SeasonRailCard } from "@/components/seasons/season-rail-card";

import { useHomeWidgets } from "../home-widgets-provider";

/**
 * The season banner, the time left, your rank and your level (#754): the
 * season card that was in this column before the widgets, now one of them.
 * It also carries what the Season countdown card showed (#996).
 */
export function SeasonWidget() {
	const { signedIn } = useHomeWidgets();
	return <SeasonRailCard signedIn={signedIn} />;
}
