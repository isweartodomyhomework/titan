import { ChartColumnIcon, MessagesSquareIcon, StoreIcon } from "lucide-react";
import type { Route } from "next";

import { navGroups } from "./nav-groups";
import type { NavChild, NavItem } from "./nav-types";

/**
 * The three main tabs that sit right under Home and Search in the rail and
 * the phone drawer (titan#742): Community, Stats and Market. Each opens its
 * first page and holds the pages that used to sit in the account menu's
 * submenus of the same names, so nothing is lost. They are not part of the
 * player's own order (Customise): the tabs always keep their place.
 */
const MAIN_TAB_PAGES: {
	href: Route;
	icon: NavItem["icon"];
	keywords: string[];
	pages: readonly string[];
	title: string;
}[] = [
	{
		href: "/forum",
		icon: MessagesSquareIcon,
		keywords: ["forum", "community"],
		pages: [
			"/forum/tags",
			"/activity",
			"/updates",
			"/return-of-the-legends",
			"/profiles",
			"/servers/parties",
			"/emotes",
		],
		title: "Community",
	},
	{
		href: "/leaderboards",
		icon: ChartColumnIcon,
		keywords: ["leaderboards", "statistics"],
		pages: [
			"/leaderboards/seasons",
			"/leaderboards/activity",
			"/leaderboards/arcade",
			"/leaderboards/countries",
			"/leaderboards/dodgeball",
			"/leaderboards?tab=couples",
			"/leaderboards/titles",
			"/titles",
			"/challenges",
			"/challenges/law-modules",
			"/stats",
			"/worldmap",
		],
		title: "Stats",
	},
	{
		href: "/market",
		icon: StoreIcon,
		keywords: ["market", "trade posts"],
		pages: ["/market/posts", "/market/orders", "/drops"],
		title: "Market",
	},
];

/** Names that read better once the page sits under a tab. */
const TAB_TITLES: Record<string, string> = {
	"/activity": "Activity feed",
	"/leaderboards/titles": "Most titles",
	"/titles": "Title races",
};

/** The catalog page or child page at `href`, as a child of a tab. */
function catalogPage(href: string): NavChild | undefined {
	const items = navGroups.flatMap((group) => group.items);
	const pick = (page: NavChild | NavItem): NavChild => ({
		auth: page.auth,
		flag: page.flag,
		href: page.href,
		keywords: page.keywords,
		minRole: page.minRole,
		signedOut: page.signedOut,
		title: TAB_TITLES[page.href] ?? page.title,
	});
	for (const item of items) {
		if (!item.external && item.href === href) {
			return pick(item);
		}
	}
	for (const item of items) {
		const child = (item.children ?? []).find((c) => c.href === href);
		if (child) {
			return pick(child);
		}
	}
	return undefined;
}

/** The main tabs as rail rows, their pages under them. */
export const MAIN_TABS: NavItem[] = MAIN_TAB_PAGES.map((tab) => ({
	children: tab.pages.flatMap((href) => catalogPage(href) ?? []),
	href: tab.href,
	icon: tab.icon,
	keywords: tab.keywords,
	title: tab.title,
}));

/** Every page a main tab opens or holds. */
export const MAIN_TAB_HREFS = new Set<string>(
	MAIN_TAB_PAGES.flatMap((tab) => [tab.href, ...tab.pages])
);
