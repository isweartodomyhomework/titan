"use client";

import { LegendsBanner } from "@/components/legends/legends-banner";

import { useWidgetSeed } from "../widget-seed";

/**
 * The legend hunt strip (who is awake, how many of the seven are beaten),
 * or the major update's strip while no hunt is on: the card that sat above
 * the widgets, now one of them (#927). It starts from the page's server read.
 */
export function HuntWidget() {
	const { hunt, nowMs } = useWidgetSeed();
	return <LegendsBanner compact hunt={hunt} nowMs={nowMs} />;
}
