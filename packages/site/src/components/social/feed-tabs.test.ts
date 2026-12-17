import { describe, expect, test } from "bun:test";
import { FEED_SCOPES } from "@hype/contracts/news";

import { feedTab, filtersFor, TAB_SCOPE, tabHref, tabsFor } from "./feed-tabs";

const OUT = { guild: undefined, signedIn: false };
const LONE = { guild: false, signedIn: true };
const MEMBER = { guild: true, signedIn: true };

describe("the home feed's tabs", () => {
	test("For You and the Guild tab need an account, Guild a guild", () => {
		expect(tabsFor(OUT)).toEqual(["trending", "recent"]);
		expect(tabsFor(LONE)).toEqual(["foryou", "trending", "recent"]);
		expect(tabsFor(MEMBER)).toEqual(["foryou", "trending", "recent", "guild"]);
	});

	test("every scope of the feed has a way to it", () => {
		const offered = [...tabsFor(MEMBER), ...filtersFor(true)];
		expect(new Set(offered.map((tab) => TAB_SCOPE[tab]))).toEqual(
			new Set(FEED_SCOPES)
		);
		expect(filtersFor(false)).toEqual(["recent", "players", "news"]);
	});

	test("an address without a tab, or with one you do not have", () => {
		expect(feedTab(null, MEMBER)).toBe("foryou");
		expect(feedTab(undefined, OUT)).toBe("trending");
		expect(feedTab("foryou", OUT)).toBe("trending");
		expect(feedTab("following", OUT)).toBe("trending");
		expect(feedTab("guild", LONE)).toBe("foryou");
		expect(feedTab("nonsense", MEMBER)).toBe("foryou");
		expect(feedTab(["recent", "news"], MEMBER)).toBe("foryou");
	});

	test("a tab you have is kept, the Guild tab while the guild loads too", () => {
		expect(feedTab("recent", OUT)).toBe("recent");
		expect(feedTab("news", OUT)).toBe("news");
		expect(feedTab("following", LONE)).toBe("following");
		expect(feedTab("guild", { guild: undefined, signedIn: true })).toBe(
			"guild"
		);
	});

	test("the address names the tab and keeps the rest of it", () => {
		const at = "https://titan.tf/?x=1#feed";
		expect(tabHref(at, "recent", true)).toBe("/?x=1&tab=recent#feed");
		expect(tabHref("https://titan.tf/?tab=news", "foryou", true)).toBe("/");
		expect(tabHref("https://titan.tf/activity", "trending", false)).toBe(
			"/activity"
		);
		expect(tabHref("https://titan.tf/", "trending", true)).toBe(
			"/?tab=trending"
		);
	});
});
