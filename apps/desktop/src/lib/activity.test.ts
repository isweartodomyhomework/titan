import { describe, expect, test } from "bun:test";

import { activityOf, pollEvery } from "./activity";

describe("activityOf", () => {
	test("hidden wins over everything", () => {
		expect(activityOf({ focused: true, hidden: true, playing: false })).toBe(
			"hidden"
		);
		expect(activityOf({ focused: false, hidden: true, playing: true })).toBe(
			"hidden"
		);
	});

	test("out of focus is quiet only while TF2 runs", () => {
		expect(activityOf({ focused: false, hidden: false, playing: true })).toBe(
			"quiet"
		);
		expect(activityOf({ focused: false, hidden: false, playing: false })).toBe(
			"active"
		);
	});

	test("in front is active, TF2 or not", () => {
		expect(activityOf({ focused: true, hidden: false, playing: true })).toBe(
			"active"
		);
	});
});

describe("pollEvery", () => {
	test("in front keeps the usual rate", () => {
		expect(pollEvery("active", 2000, 15_000)).toBe(2000);
		expect(pollEvery("active", 30_000, false)).toBe(30_000);
	});

	test("quiet slows down or stops", () => {
		expect(pollEvery("quiet", 2000, 15_000)).toBe(15_000);
		expect(pollEvery("quiet", 30_000, false)).toBe(false);
	});

	test("quiet is never faster than the usual rate", () => {
		expect(pollEvery("quiet", 60_000, 15_000)).toBe(60_000);
	});

	test("hidden stops polling", () => {
		expect(pollEvery("hidden", 2000, 15_000)).toBe(false);
	});
});
