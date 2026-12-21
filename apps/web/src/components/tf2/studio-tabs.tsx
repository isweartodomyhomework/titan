"use client";

import { SubNav, type SubNavItem } from "@/components/site/sub-nav";
import { useFlags } from "@/hooks/use-flags";

const FILM: SubNavItem = { exact: true, href: "/sfm", title: "Film" };
const HUD: SubNavItem = { href: "/sfm/hud", title: "HUD builder" };
const MISSIONS: SubNavItem = { href: "/sfm/missions", title: "Mission Maker" };

/**
 * Studio's tabs: the film maker, the HUD builder (#742) and the MvM Mission
 * Maker (#919). While the `hudBuilder` flag is off the builder is held off
 * (its layout sends /sfm/hud to the downloads), so its tab is left out.
 */
export function StudioTabs() {
	const { hudBuilder } = useFlags();
	return (
		<SubNav
			items={hudBuilder ? [FILM, HUD, MISSIONS] : [FILM, MISSIONS]}
			label="Studio"
		/>
	);
}
