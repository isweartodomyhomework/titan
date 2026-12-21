"use client";

import { SubNav, type SubNavItem } from "@/components/site/sub-nav";

import { type MarketTab, type MarketView, marketViewQuery } from "./filters";

/** A section of the market that switches in place, with its own address. */
function tabItem(
	tab: MarketTab,
	title: string,
	view: MarketView,
	onTab: (tab: MarketTab) => void
): SubNavItem {
	const qs = marketViewQuery({ ...view, sell: "", tab });
	return {
		active: view.tab === tab,
		href: `/market${qs ? `?${qs}` : ""}`,
		onSelect: () => onTab(tab),
		title,
	};
}

/**
 * The sections of the market as links: Listings, Mystery boxes, The Outpost
 * and My market switch in place (each has its own address, so it can be
 * opened in a new tab or shared). The Outpost is the one trading page: titan
 * trade posts moved into it next to TF2 items (#1356), so it always shows.
 * The row scrolls sideways on a narrow phone.
 */
export function MarketTabs({
	view,
	onTab,
}: {
	view: MarketView;
	onTab: (tab: MarketTab) => void;
}) {
	const items: SubNavItem[] = [
		tabItem("listings", "Listings", view, onTab),
		tabItem("mysteryboxes", "Mystery boxes", view, onTab),
		tabItem("tf2", "The Outpost", view, onTab),
		tabItem("mine", "My market", view, onTab),
	];
	return <SubNav items={items} label="Market sections" scroll={false} />;
}
