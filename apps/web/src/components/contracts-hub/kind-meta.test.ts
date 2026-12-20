import { describe, expect, test } from "bun:test";

import { KIND, kindLabel } from "./kind-meta";

const OLD_WORDS_RE = /\b(jobs?|quests?)\b/i;

describe("kind names on the contracts page", () => {
	test("every kind is a contract: no tab or tag says job or quest", () => {
		for (const meta of Object.values(KIND)) {
			expect(`${meta.label} ${meta.plural}`).not.toMatch(OLD_WORDS_RE);
		}
		expect(kindLabel({ kind: "job", tier: null })).toBe("Board");
		expect(kindLabel({ kind: "quest", tier: null })).toBe("Drop");
		expect(KIND.quest.plural).toBe("Drops");
	});
});
