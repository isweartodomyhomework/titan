/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { parseCents, parseWhole } from "./staff-fields";

describe("staff console fields", () => {
	test("whole numbers only, spaces trimmed", () => {
		expect(parseWhole(" 12 ")).toBe(12);
		expect(parseWhole("0")).toBe(0);
		expect(parseWhole("1.5")).toBeUndefined();
		expect(parseWhole("-1")).toBeUndefined();
		expect(parseWhole("")).toBeUndefined();
	});

	test("dollars become cents; a bare 0 is allowed, other zero amounts are not", () => {
		expect(parseCents("2.29")).toBe(229);
		expect(parseCents(" 10 ")).toBe(1000);
		expect(parseCents("0")).toBe(0);
		expect(parseCents("0.00")).toBeUndefined();
		expect(parseCents("abc")).toBeUndefined();
	});
});
