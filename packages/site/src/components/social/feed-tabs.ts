// The home feed's tabs (#507): what each one reads, which ones a viewer gets
// and how the address names them. The server reads this too (timeline.tsx).
import type { FeedScope } from "./news/types";

export type FeedTab =
	| "following"
	| "foryou"
	| "guild"
	| "news"
	| "players"
	| "recent"
	| "trending";

export const TAB_LABEL: Record<FeedTab, string> = {
	following: "Following",
	foryou: "For You",
	guild: "Guild",
	news: "News",
	players: "Players",
	recent: "Recent",
	trending: "Trending",
};

export const TAB_SCOPE: Record<FeedTab, FeedScope> = {
	following: "following",
	foryou: "foryou",
	guild: "guild",
	news: "news",
	players: "users",
	recent: "all",
	trending: "trending",
};

export interface TabViewer {
	/** In a guild. `undefined` while that is not known yet. */
	guild: boolean | undefined;
	signedIn: boolean;
}

/** The tab an address without `?tab=` shows. */
export const firstTab = (signedIn: boolean): FeedTab =>
	signedIn ? "foryou" : "trending";

export function tabsFor({ guild, signedIn }: TabViewer): FeedTab[] {
	if (!signedIn) {
		return ["trending", "recent"];
	}
	return ["foryou", "trending", "recent", ...(guild ? ["guild" as const] : [])];
}

/** What Recent can be narrowed to, all of it first. */
export const filtersFor = (signedIn: boolean): FeedTab[] => [
	"recent",
	...(signedIn ? ["following" as const] : []),
	"players",
	"news",
];

/**
 * The tab the address asks for, or the first one when this viewer does not
 * have it (signed out meanwhile, or no longer in a guild). The Guild tab
 * stays while the guild is not known yet.
 */
export function feedTab(asked: unknown, viewer: TabViewer): FeedTab {
	const guild = viewer.guild !== false;
	const offered = [
		...tabsFor({ ...viewer, guild }),
		...filtersFor(viewer.signedIn),
	];
	return offered.find((tab) => tab === asked) ?? firstTab(viewer.signedIn);
}

/** `href` with the tab in it, as a path. The first tab needs no mention. */
export function tabHref(href: string, tab: FeedTab, signedIn: boolean): string {
	const url = new URL(href);
	if (tab === firstTab(signedIn)) {
		url.searchParams.delete("tab");
	} else {
		url.searchParams.set("tab", tab);
	}
	return `${url.pathname}${url.search}${url.hash}`;
}
