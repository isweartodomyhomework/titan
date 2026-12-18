/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { sectionItems } from "./nav-layout";
import { activeNav, placeOfItem, SIDEBAR_ITEMS } from "./sidebar-items";

const MAIN = { id: "main", items: SIDEBAR_ITEMS.map((item) => item.id) };

describe("sidebar items (#742)", () => {
	test("Community and Market are main tabs right after Home", () => {
		expect(SIDEBAR_ITEMS.slice(0, 3).map(placeOfItem)).toEqual([
			"home",
			"site/forum",
			"site/market",
		]);
	});

	test("Stats, Chat, Maps, Events and Titan's own pages sit under Community, not in the list", () => {
		const community = SIDEBAR_ITEMS.find((item) => item.id === "community");
		expect(community?.children?.map((c) => c.label)).toEqual([
			"Stats",
			"Chat",
			"Maps",
			"Events",
			"We are Titan",
			"Startups hosting",
			"Sponsorship",
		]);
		expect(community?.children?.slice(4).map(placeOfItem)).toEqual([
			"site/weare",
			"site/startups",
			"site/sponsorship",
		]);
		const top = SIDEBAR_ITEMS.map((item) => item.id);
		for (const id of [
			"stats",
			"chat",
			"maps",
			"events",
			"weare",
			"startups",
			"sponsorship",
		]) {
			expect(top).not.toContain(id);
		}
	});

	test("the open page under a tab wins over the tab", () => {
		expect(activeNav(SIDEBAR_ITEMS, "chat")).toEqual({
			child: "chat",
			top: "community",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/leaderboards/seasons")).toEqual({
			child: "stats",
			top: "community",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/startups/order")).toEqual({
			child: "startups",
			top: "community",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/forum/42")).toEqual({
			child: null,
			top: "community",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/market")).toEqual({
			child: null,
			top: "market",
		});
		expect(activeNav(SIDEBAR_ITEMS, "site/marketplace")).toEqual({
			child: null,
			top: null,
		});
		expect(activeNav(SIDEBAR_ITEMS, "downloads/hud")).toEqual({
			child: null,
			top: "downloads",
		});
	});

	test("a saved list keeps the player's order, and Chat drops out of it", () => {
		const saved = {
			sections: [
				{
					hidden: ["chat", "feed"],
					id: "main",
					order: ["servers", "chat", "home", "feed"],
				},
			],
			updatedAt: "2026-12-15T10:00:00.000Z",
			version: 1 as const,
		};
		const shown = sectionItems(MAIN, saved, "home");
		const ids = shown.map((item) => item.id);
		expect(ids).not.toContain("chat");
		expect(ids.indexOf("servers")).toBeLessThan(ids.indexOf("home"));
		expect(ids.indexOf("home")).toBeLessThan(ids.indexOf("feed"));
		expect(ids).toContain("community");
		expect(ids).toContain("market");
		expect(shown.find((item) => item.id === "feed")?.hidden).toBe(true);
	});
});
