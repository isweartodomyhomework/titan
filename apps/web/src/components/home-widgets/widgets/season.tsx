"use client";

import { SeasonRailCard } from "@/components/seasons/season-rail-card";

import { useHomeWidgets } from "../home-widgets-provider";

/**
 * The season banner and your level (#754): the season card that was in this
 * column before the widgets, now one of them.
 */
export function SeasonWidget() {
	const { signedIn } = useHomeWidgets();
	return <SeasonRailCard signedIn={signedIn} />;
}
