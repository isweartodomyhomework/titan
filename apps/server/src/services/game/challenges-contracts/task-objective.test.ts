import { describe, expect, it } from "bun:test";
import { describeRule } from "@hype/contracts/law-words";

import { objectiveOf } from "./task-objective";

// titantf/titan#981: the game shows each task's objective in the site's words.
const rule = {
	filter: { self: { classes: ["scout" as const] }, v: 1 as const },
	module: "kill",
	moduleClass: "count" as const,
	moduleDescription: "Kill players",
};

describe("objectiveOf", () => {
	it("keeps the staff label", () => {
		expect(objectiveOf("Kills", rule, 5, "tasks")).toBe("Kills");
	});

	it("writes the hub sentence when there is no label", () => {
		const text = objectiveOf("  ", rule, 18, "tasks");
		expect(text).toBe(describeRule(rule, 18).sentence);
		expect(text).toContain("18");
		expect(text).toContain("as Scout");
	});

	it("uses a goal of 1 for score contracts, as the hub does", () => {
		expect(objectiveOf(null, rule, 250, "score")).toBe(
			describeRule(rule, 1).sentence
		);
	});
});
