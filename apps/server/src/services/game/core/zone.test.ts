// `profile.zone` for the game servers (#960): offset and label of the
// player's own zone at a given moment, UTC when they have none.
import { describe, expect, test } from "bun:test";

import { gameZone, offsetLabel } from "./zone";

const JAN = new Date("2026-01-15T12:00:00Z");
const JUL = new Date("2026-07-15T12:00:00Z");

describe("gameZone", () => {
	test("a saved zone gives its offset and short name", () => {
		expect(gameZone("Asia/Singapore", JAN)).toEqual({
			label: "SGT",
			name: "Asia/Singapore",
			offsetSeconds: 8 * 3600,
			set: true,
		});
	});

	test("daylight saving moves the offset and the label", () => {
		expect(gameZone("America/New_York", JAN)).toMatchObject({
			label: "EST",
			offsetSeconds: -5 * 3600,
		});
		expect(gameZone("America/New_York", JUL)).toMatchObject({
			label: "EDT",
			offsetSeconds: -4 * 3600,
		});
	});

	test("a zone with no short English name falls back to the offset", () => {
		expect(gameZone("Asia/Kathmandu", JAN)).toMatchObject({
			label: "UTC+5:45",
			offsetSeconds: 5 * 3600 + 45 * 60,
		});
	});

	test("no zone, or an unknown one, is UTC and not set", () => {
		const utc = { label: "UTC", name: "UTC", offsetSeconds: 0, set: false };
		expect(gameZone("", JAN)).toEqual(utc);
		expect(gameZone(null, JAN)).toEqual(utc);
		expect(gameZone(undefined, JAN)).toEqual(utc);
		expect(gameZone("Mars/Olympus_Mons", JAN)).toEqual(utc);
	});
});

describe("offsetLabel", () => {
	test("whole and part hours", () => {
		expect(offsetLabel(0)).toBe("UTC");
		expect(offsetLabel(480)).toBe("UTC+8");
		expect(offsetLabel(-210)).toBe("UTC-3:30");
	});
});
