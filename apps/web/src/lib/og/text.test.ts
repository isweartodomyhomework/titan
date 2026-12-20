/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { clampText, countOf, formatCount, hexColor } from "./text";
import { withAlpha } from "./theme";

describe("formatCount and countOf", () => {
	test("group thousands and round", () => {
		expect(formatCount(1126)).toBe("1,126");
		expect(formatCount(12.6)).toBe("13");
	});

	test("pick the singular only for one", () => {
		expect(countOf(1, "owner")).toBe("1 owner");
		expect(countOf(0, "owner")).toBe("0 owners");
		expect(countOf(2, "reply", "replies")).toBe("2 replies");
		expect(countOf(4512, "hour")).toBe("4,512 hours");
	});
});

describe("clampText", () => {
	test("leaves short text alone but flattens whitespace", () => {
		expect(clampText("  a\n b  ", 10)).toBe("a b");
	});

	test("cuts long text on a word with an ellipsis", () => {
		const out = clampText("the quick brown fox jumps over the lazy dog", 20);
		expect(out).toBe("the quick brown fox…");
		expect(out.length).toBeLessThanOrEqual(20);
	});

	test("cuts a long word mid-word", () => {
		expect(clampText("abcdefghijklmnopqrstuvwxyz", 10)).toBe("abcdefghi…");
	});
});

describe("hexColor and withAlpha", () => {
	test("read six-digit hex with or without #", () => {
		expect(hexColor("B09EBD")).toBe("#b09ebd");
		expect(hexColor("#4bdeff")).toBe("#4bdeff");
		expect(hexColor("red")).toBeNull();
		expect(hexColor(null)).toBeNull();
	});

	test("give satori's comma rgba for CSS rgb and hex", () => {
		expect(withAlpha("rgb(172 0 230)", 0.5)).toBe("rgba(172, 0, 230, 0.5)");
		expect(withAlpha("#4bdeff", 1)).toBe("rgba(75, 222, 255, 1)");
		expect(withAlpha("nonsense", 0.2)).toBe("rgba(75, 222, 255, 0.2)");
	});
});
