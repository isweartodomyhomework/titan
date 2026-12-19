"use client";

import { AdventBand } from "@/components/xmas/advent/advent-band";

import { useWidgetSeed } from "../widget-seed";

/**
 * The advent calendar's row (minutes played today for the current door): the
 * card that sat above the widgets, now one of them (#927). Draws nothing
 * while no calendar runs.
 */
export function AdventWidget() {
	const { advent } = useWidgetSeed();
	return <AdventBand state={advent} />;
}
