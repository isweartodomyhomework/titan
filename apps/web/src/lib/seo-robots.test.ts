// robots.txt (app/robots.ts, lib/seo-robots.ts): the old rules stay, the new
// ones keep crawlers off the renderer, design previews and re-sorted lists,
// noindex pages stay crawlable, and the sitemap line points at the index.
import { describe, expect, test } from "bun:test";

import robots from "@/app/robots";

import { isDisallowed, ROBOTS_DISALLOW } from "./seo-robots";

describe("robots.txt", () => {
	test("keeps the old rules and adds the new ones", () => {
		const { rules, sitemap } = robots();
		const rule = Array.isArray(rules) ? rules[0] : rules;
		expect(rule?.userAgent).toBe("*");
		expect(rule?.allow).toBe("/");
		for (const path of [
			"/admin",
			"/api/",
			"/settings",
			"/tickets",
			"/billing",
			"/orders",
			"/cart",
			"/notifications",
			"/login",
			"/render/",
			"/*-preview",
		]) {
			expect(rule?.disallow).toContain(path);
		}
		expect(rule?.disallow).toEqual([...ROBOTS_DISALLOW]);
		expect(String(sitemap)).toMatch(/^https?:\/\/[^/]+\/sitemap\.xml$/);
	});

	test("matches paths the way crawlers read the patterns", () => {
		for (const path of [
			"/admin/users",
			"/api/auth/callback/steam",
			"/settings/profile",
			"/market-preview",
			"/achievements-preview",
			"/forum?sort=top",
			"/forum?tab=new&sort=top",
			"/market/listings?page=2&cursor=abc",
			"/render/worn",
		]) {
			expect(isDisallowed(path)).toBe(true);
		}
		for (const path of [
			"/",
			"/forum",
			"/forum?page=2",
			"/market/5f0000000000000000000001",
			"/u/76561198000000001",
			"/maps/cp_badlands",
			"/updates?type=blog",
			"/preview-notes",
			"/docs/getting-started",
			// noindex pages: crawlers must fetch them to read the tag.
			"/search?q=hat",
			"/inventory/76561198000000001",
			"/loadout",
			"/success",
		]) {
			expect(isDisallowed(path)).toBe(false);
		}
	});
});
