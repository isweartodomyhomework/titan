// Which challenges can count on the calling server (titantf/titan#812).
import { describe, expect, test } from "bun:test";

import {
	gameFit,
	gamemodeRuleMatches,
	isNarrow,
	serverModes,
} from "./game-fit";

const MVM = serverModes(["mvm"]);
const names = (tags: string[]) => serverModes(tags).map((m) => m.name);

describe("serverModes", () => {
	test("an MvM server also runs Attack on Teufort and Machine Attacks", () => {
		expect(names(["mvm"])).toEqual([
			"Attack on Teufort",
			"Machine Attacks",
			"MvM",
		]);
	});

	test("a tag naming a mode is that mode; other tags name none", () => {
		expect(names(["Jailbreak", "new"])).toEqual(["Jailbreak"]);
		expect(names(["x1000"])).toEqual(["x1000"]);
		expect(names(["new", "constructor"])).toEqual([]);
		expect(names([])).toEqual([]);
	});
});

describe("gamemodeRuleMatches", () => {
	test("as the plugin reads it: * contains, # dropped, any case", () => {
		const aot = "Attack on Teufort";
		expect(gamemodeRuleMatches("*attack on teufort", aot)).toBe(true);
		expect(gamemodeRuleMatches("#MvM", "mvm")).toBe(true);
		expect(gamemodeRuleMatches("MvM", "MvM x10")).toBe(false);
		expect(gamemodeRuleMatches("*", "anything")).toBe(true);
		expect(gamemodeRuleMatches("paused", "MvM")).toBe(false);
	});
});

describe("gameFit", () => {
	const aot = { gamemodes: { any: ["*attack on teufort"] }, v: 1 as const };
	const plain = { v: 1 as const };

	test("Night of the Attack's Win Waves fits an MvM server", () => {
		expect(gameFit(aot, "win_wave", MVM)).toBe("here");
		expect(gameFit(aot, "complete_mission", MVM)).toBe("here");
	});

	test("a rule or code no mode of the server has never counts", () => {
		const jailbreak = { gamemodes: { any: ["Jailbreak"] }, v: 1 as const };
		expect(gameFit(jailbreak, "kill", MVM)).toBe("elsewhere");
		const paused = { gamemodes: { any: ["paused"] }, v: 1 as const };
		expect(gameFit(paused, "kill", MVM)).toBe("elsewhere");
		const notMvm = {
			gamemodes: { none: ["*attack on teufort", "MvM", "Machine Attacks"] },
			v: 1 as const,
		};
		expect(gameFit(notMvm, "kill", MVM)).toBe("elsewhere");
		// No mode rule, but a flag objective: MvM servers have no flags.
		expect(gameFit(plain, "capture_flag", MVM)).toBe("elsewhere");
		const onJailbreak = serverModes(["Jailbreak"]);
		expect(gameFit(aot, "win_wave", onJailbreak)).toBe("elsewhere");
	});

	test("no mode rule fits anywhere; an unknown server can't tell", () => {
		expect(gameFit(plain, "kill", MVM)).toBe("anywhere");
		expect(gameFit(aot, "win_wave", [])).toBe("anywhere");
		expect(gameFit(plain, "capture_flag", [])).toBe("anywhere");
	});

	test("a task on MvM maps alone is an MvM task", () => {
		const ghost = {
			caseSensitive: false,
			match: "contains" as const,
			pattern: "mvm_ghost_town",
		};
		const ghostTown = { maps: { any: [ghost] }, v: 1 as const };
		expect(gameFit(ghostTown, "collect_soul", MVM)).toBe("here");
		const onJailbreak = serverModes(["Jailbreak"]);
		expect(gameFit(ghostTown, "kill", onJailbreak)).toBe("elsewhere");
	});
});

describe("isNarrow", () => {
	test("a class, map or kill type rule is narrow; a target rule is not", () => {
		const giants = {
			target: {
				giant: true,
				kind: "robot" as const,
				sameTeam: false,
				self: false,
			},
			v: 1 as const,
		};
		const ctf = {
			caseSensitive: false,
			match: "contains" as const,
			pattern: "ctf_",
		};
		expect(isNarrow({ v: 1 })).toBe(false);
		expect(isNarrow(giants)).toBe(false);
		expect(isNarrow({ self: { classes: ["pyro"] }, v: 1 })).toBe(true);
		expect(isNarrow({ maps: { any: [ctf] }, v: 1 })).toBe(true);
		expect(isNarrow({ killTypes: { any: [3] }, v: 1 })).toBe(true);
		expect(isNarrow({ maps: { any: [] }, self: {}, v: 1 })).toBe(false);
		expect(isNarrow({ self: { state: "alive" }, v: 1 })).toBe(false);
	});
});
