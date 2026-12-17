/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { StaffServerChoices } from "@hype/contracts/admin";

import { banMinutes, customLengthProblem } from "./ban-length";
import {
	isAllServers,
	scopeProblem,
	scopeText,
	scopeValue,
} from "./server-scope";
import {
	formatGrantFlags,
	lettersForRole,
	ROLE_PRESETS,
	roleFlagState,
} from "./staff-presets";

const A = "a".repeat(24);
const B = "b".repeat(24);
const choices: StaffServerChoices = {
	modes: [{ count: 2, id: "tag:mvm", label: "mvm" }],
	servers: [
		{ id: A, label: "12", live: true, name: "MvM 12", region: "eu", tags: [] },
		{ id: B, label: "14", live: false, name: "MvM 14", region: "eu", tags: [] },
	],
};

describe("server scope", () => {
	test("all servers: nothing, empty or a star", () => {
		expect(isAllServers(undefined)).toBe(true);
		expect(isAllServers([])).toBe(true);
		expect(isAllServers(["*", A])).toBe(true);
		expect(isAllServers([A])).toBe(false);
	});

	test("a chosen scope needs one entry", () => {
		expect(scopeProblem(true, [])).toBeNull();
		expect(scopeProblem(false, [A])).toBeNull();
		expect(scopeProblem(false, [])).toContain("Choose at least one");
		expect(scopeValue(true, [A])).toEqual(["*"]);
		expect(scopeValue(false, ["tag:mvm", A])).toEqual([A, "tag:mvm"]);
	});

	test("words for a scope", () => {
		expect(scopeText(["*"])).toBe("All servers");
		expect(scopeText([A], choices)).toBe("Server #12");
		expect(scopeText([A, B, "tag:mvm"], choices)).toBe(
			"Servers #12, #14 and mode mvm"
		);
		expect(scopeText([A, B])).toBe("2 servers");
		expect(scopeText(["c".repeat(24), A], choices)).toBe(
			"Server #12 and 1 more"
		);
	});
});

describe("ban length", () => {
	test("presets in minutes, permanent as null", () => {
		expect(banMinutes("0", "", "hours")).toBeNull();
		expect(banMinutes("1440", "", "hours")).toBe(1440);
	});

	test("custom lengths", () => {
		expect(banMinutes("custom", "90", "minutes")).toBe(90);
		expect(banMinutes("custom", "2", "hours")).toBe(120);
		expect(banMinutes("custom", "3", "days")).toBe(4320);
		expect(banMinutes("custom", "", "days")).toBeNull();
		expect(customLengthProblem("1.5", "hours")).toContain("whole number");
		expect(customLengthProblem("0", "days")).toContain("whole number");
		expect(customLengthProblem("3651", "days")).toContain("10 years");
		expect(customLengthProblem("3650", "days")).toBeNull();
	});
});

describe("staff presets", () => {
	test("presets match the shared staff sync spec", () => {
		expect(ROLE_PRESETS.root).toEqual({ immunity: 100, letters: "z" });
		expect(ROLE_PRESETS.admin.immunity).toBe(80);
		expect(ROLE_PRESETS.mod.immunity).toBe(50);
	});

	test("the role letter is fixed, higher role letters are locked", () => {
		expect(roleFlagState("admin", "b")).toBe("role");
		expect(roleFlagState("mod", "o")).toBe("role");
		expect(roleFlagState("mod", "b")).toBe("higher");
		expect(roleFlagState("admin", "z")).toBe("higher");
		expect(roleFlagState("admin", "c")).toBe("free");
	});

	test("stored flags keep letters in order with the immunity", () => {
		expect(lettersForRole("mod", "kca")).toContain("o");
		expect(formatGrantFlags("admin", "kcb", 80)).toBe("bck:80");
		expect(formatGrantFlags("mod", "o", 0)).toBe("o");
	});
});
