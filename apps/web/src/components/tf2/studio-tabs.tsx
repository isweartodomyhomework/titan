"use client";

import { SubNav } from "@/components/site/sub-nav";
import { useFlags } from "@/hooks/use-flags";

/**
 * Studio's tabs: the film maker and the HUD builder (#742). While the
 * `hudBuilder` flag is off the builder is held off (its layout sends /sfm/hud
 * to the downloads), so the one tab left needs no bar.
 */
export function StudioTabs() {
	const { hudBuilder } = useFlags();
	if (!hudBuilder) {
		return null;
	}
	return (
		<SubNav
			items={[
				{ exact: true, href: "/sfm", title: "Film" },
				{ href: "/sfm/hud", title: "HUD builder" },
			]}
			label="Studio"
		/>
	);
}
