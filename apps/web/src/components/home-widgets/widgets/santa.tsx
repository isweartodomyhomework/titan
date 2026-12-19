"use client";

import { SantaRailCard } from "@/components/secret-santa/santa-rail-card";

/**
 * The Secret Santa round (sign up, your giftee, the clock): the card that sat
 * under the widgets, now one of them (#927). Draws nothing while no round
 * runs.
 */
export function SantaWidget() {
	return <SantaRailCard />;
}
