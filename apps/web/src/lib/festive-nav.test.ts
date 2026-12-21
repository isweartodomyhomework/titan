/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { type FestiveNavId, festiveNavAt } from "./festive-nav";

const at = (iso: string) => Date.parse(iso);
const BOTH: FestiveNavId[] = ["secret-santa", "advent"];
const SANTA: FestiveNavId[] = ["secret-santa"];

describe("festiveNavAt (#1334)", () => {
	test("nothing outside the season", () => {
		expect(festiveNavAt(at("2026-06-15T12:00:00Z"))).toEqual([]);
		expect(festiveNavAt(at("2026-11-30T23:59:59Z"))).toEqual([]);
	});

	test("both rows from 1 December, Secret Santa first", () => {
		expect(festiveNavAt(at("2026-12-01T00:00:00Z"))).toEqual(BOTH);
		expect(festiveNavAt(at("2026-12-31T23:59:59Z"))).toEqual(BOTH);
	});

	test("January: only Secret Santa, until gifts are delivered", () => {
		expect(festiveNavAt(at("2027-01-01T00:00:00Z"))).toEqual(SANTA);
		// 25 Dec + 30 days = 24 Jan 00:00 UTC.
		expect(festiveNavAt(at("2027-01-23T23:59:59Z"))).toEqual(SANTA);
		expect(festiveNavAt(at("2027-01-24T00:00:00Z"))).toEqual([]);
	});

	test("comes back every year", () => {
		expect(festiveNavAt(at("2031-12-10T08:00:00Z"))).toEqual(BOTH);
	});
});
