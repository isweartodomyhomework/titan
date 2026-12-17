// The rebirth docs page quotes the rebirth rules: each number on it is
// compared with the constants the server enforces (docs/CONVENTIONS.md
// "Runtime testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	REBIRTH_BADGES,
	REBIRTH_CHEST_TIER,
	REBIRTH_RULES,
	rebirthMark,
} from "@hype/contracts/rebirth";

import { xpForLevel } from "./services/core/level";
import { planRebirth } from "./services/rebirth/plan";

const doc = (path: string) =>
	readFileSync(
		join(import.meta.dir, "../../fumadocs/content/docs", path),
		"utf8"
	).replaceAll("\r\n", "\n");

describe("the rebirth docs quote the rules", () => {
	const page = doc("progression/rebirth.mdx");

	test("level and boost of every rebirth", () => {
		for (const [i, rule] of REBIRTH_RULES.entries()) {
			const name = `R${i + 1}${i + 1 === REBIRTH_RULES.length ? " and up" : ""}`;
			expect(page).toContain(
				`| ${name} | ${rule.level} | **${rule.boost}x** |`
			);
		}
		const top = Math.max(...REBIRTH_RULES.map((r) => r.boost));
		expect(page).toContain(`**${top}x** is the highest boost`);
		expect(page).toContain(`At level **${REBIRTH_RULES[0]?.level}** you can`);
	});

	test("the badges and the chest", () => {
		const last = REBIRTH_BADGES.at(-1);
		const list = `${REBIRTH_BADGES.slice(0, -1).join(", ")} and ${last}`;
		expect(page).toContain(`**${list}** rebirths`);
		expect(REBIRTH_CHEST_TIER).toBe("legendary");
		expect(page).toContain("A **Legendary chest**");
	});

	test("the worked examples", () => {
		for (const level of [150, 1200]) {
			const plan = planRebirth(0, xpForLevel(level));
			expect(page).toContain(
				`| ${level.toLocaleString("en-US")} | ${rebirthMark(plan?.to)}, level ${plan?.levelAfter} |`
			);
		}
	});

	test("the other pages name the same first level and boosts", () => {
		expect(doc("progression/index.mdx")).toContain(
			`From level ${REBIRTH_RULES[0]?.level}`
		);
		const levels = doc("getting-started/levels.mdx");
		expect(levels).toContain(`From level ${REBIRTH_RULES[0]?.level} you can`);
		expect(levels).toContain("multiplied by 1.5 to\n3, for good");
	});
});
