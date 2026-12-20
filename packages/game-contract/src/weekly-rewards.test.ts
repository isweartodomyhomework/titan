// Weekly playtime reward tiers (#197): every label the game and the website
// show names exactly the items the server grants, and the player docs
// (progression/dailies.mdx) list the same rewards.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { WEEKLY_REWARD_TIERS } from "./index";

const DOCS = readFileSync(
	join(
		import.meta.dir,
		"../../../apps/fumadocs/content/docs/progression/dailies.mdx"
	),
	"utf8"
);

const LEGACY_ID = /^\d+$/;

describe("weekly playtime reward tiers", () => {
	test("hours rise and every tier has its own key and profile flag", () => {
		const hours = WEEKLY_REWARD_TIERS.map((t) => t.hours);
		expect([...hours].sort((a, b) => a - b)).toEqual(hours);
		expect(new Set(WEEKLY_REWARD_TIERS.map((t) => t.key)).size).toBe(
			WEEKLY_REWARD_TIERS.length
		);
		expect(new Set(WEEKLY_REWARD_TIERS.map((t) => t.flag)).size).toBe(
			WEEKLY_REWARD_TIERS.length
		);
	});

	test("the label lists the granted items in order", () => {
		for (const tier of WEEKLY_REWARD_TIERS) {
			const items: readonly {
				itemRef: string;
				name: string;
				qty: number;
			}[] = tier.items;
			const parts = tier.label.split(" + ");
			expect(parts).toHaveLength(items.length);
			for (const [i, item] of items.entries()) {
				expect(item.itemRef).toMatch(LEGACY_ID);
				expect(item.qty).toBeGreaterThanOrEqual(1);
				const part = parts[i] ?? "";
				expect(part).toContain(item.name);
				expect(part.startsWith(`${item.qty}x `)).toBe(item.qty > 1);
			}
		}
	});

	test("every item has a quality the chat line can colour", () => {
		const qualities = new Set([
			"Common",
			"Uncommon",
			"Rare",
			"Epic",
			"Legendary",
		]);
		for (const tier of WEEKLY_REWARD_TIERS) {
			for (const item of tier.items) {
				expect(qualities.has(item.quality)).toBe(true);
			}
		}
	});

	test("the player docs show every tier's reward", () => {
		for (const tier of WEEKLY_REWARD_TIERS) {
			expect(DOCS).toContain(`| ${tier.hours} hours | ${tier.label} |`);
		}
	});
});
