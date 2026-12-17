import { describe, expect, it } from "bun:test";

import {
	countArg,
	parseCompare,
	parseMatchMarkers,
	stripSideSuffixes,
} from "./legacy-tokens";

describe("parseCompare", () => {
	it("maps the e|m|l flags to eq, gte, lte", () => {
		expect(parseCompare("10", "e")).toEqual({ op: "eq", value: 10 });
		expect(parseCompare(" 2.5 ", " m ")).toEqual({ op: "gte", value: 2.5 });
		expect(parseCompare("0", "l")).toEqual({ op: "lte", value: 0 });
	});

	it("is null for an unknown flag or a value that is not a number", () => {
		expect(parseCompare("10", "q")).toBeNull();
		expect(parseCompare("10", undefined)).toBeNull();
		expect(parseCompare("abc", "e")).toBeNull();
		expect(parseCompare("Infinity", "e")).toBeNull();
	});

	it("is null without a value", () => {
		expect(parseCompare(undefined, "e")).toBeNull();
		expect(parseCompare(" ", "e")).toBeNull();
	});
});

describe("countArg", () => {
	it("reads whole numbers and refuses everything else", () => {
		expect(countArg("4")).toBe(4);
		expect(countArg(" 0 ")).toBe(0);
		for (const bad of [undefined, "", "x", "-1", "1.5"]) {
			expect(countArg(bad)).toBeNull();
		}
	});
});

describe("stripSideSuffixes", () => {
	it("drops every !NOT, !ENEMY and !SELF and trims", () => {
		expect(stripSideSuffixes(" weapon!ENEMY!NOT ")).toBe("weapon");
		expect(stripSideSuffixes("18!NOT!NOT")).toBe("18");
		expect(stripSideSuffixes("16!SELF")).toBe("16");
		expect(stripSideSuffixes(undefined)).toBe("");
	});
});

describe("parseMatchMarkers", () => {
	it("reads # as case-sensitive and * as contains, and strips both", () => {
		expect(parseMatchMarkers("*bo#")).toEqual({
			caseSensitive: true,
			match: "contains",
			text: "bo",
		});
		expect(parseMatchMarkers(" pl_upward ")).toEqual({
			caseSensitive: false,
			match: "exact",
			text: "pl_upward",
		});
		expect(parseMatchMarkers("*#").text).toBe("");
	});
});
