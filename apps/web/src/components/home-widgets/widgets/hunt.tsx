"use client";

import { LegendsBanner } from "@/components/legends/legends-banner";
import { LegendsHuntCard } from "@/components/legends/legends-hunt-card";
import { huntCardPick } from "@/components/legends/legends-hunt-card-pick";

import { useWidgetSeed } from "../widget-seed";

/**
 * The legend hunt card while the hunt is on: the legend on the stage as
 * their own 3D merc, the seven marks at their feet (#996). The poster of
 * the seven (the major update's strip) while no hunt is on or once all
 * seven are beaten. It starts from the page's server read.
 */
export function HuntWidget() {
	const { hunt, nowMs } = useWidgetSeed();
	if (huntCardPick(hunt, nowMs)) {
		return <LegendsHuntCard hunt={hunt} nowMs={nowMs} />;
	}
	return <LegendsBanner compact hunt={hunt} nowMs={nowMs} />;
}
