import { describe, expect, test } from "bun:test";

import type { LiveEvents } from "./live-events";
import {
	liveCount,
	percentLabel,
	percentOf,
	players,
	raidEndsAt,
	timeLeft,
} from "./live-events";
import { mockLiveEvents, noLiveEvents } from "./mock-live";

describe("liveCount", () => {
	test("counts the cards; 0 hides the row", () => {
		expect(liveCount(undefined)).toBe(0);
		expect(liveCount(null)).toBe(0);
		expect(liveCount(noLiveEvents)).toBe(0);
		const raidOnly: LiveEvents = {
			...noLiveEvents,
			raid: mockLiveEvents.raid,
		};
		expect(liveCount(raidOnly)).toBe(1);
		expect(liveCount(mockLiveEvents)).toBe(3);
	});
});

describe("percentOf and percentLabel", () => {
	test("stays between 0 and 100", () => {
		expect(percentOf(50, 200)).toBe(25);
		expect(percentOf(300, 200)).toBe(100);
		expect(percentOf(-1, 200)).toBe(0);
		expect(percentOf(5, 0)).toBe(0);
	});

	test("one decimal", () => {
		expect(percentLabel(23.6261)).toBe("23.6%");
		expect(percentLabel(20.56)).toBe("20.6%");
		expect(percentLabel(100)).toBe("100.0%");
		expect(percentLabel(0)).toBe("0.0%");
	});
});

describe("timeLeft", () => {
	const now = Date.parse("2026-12-19T09:21:00Z");
	const after = (ms: number) => new Date(now + ms).toISOString();
	const MIN = 60_000;
	const HOUR = 60 * MIN;

	test("days and hours, hours and minutes, then minutes", () => {
		expect(timeLeft(after(86 * HOUR + 5 * MIN), now)).toBe("3 d 14 h");
		expect(timeLeft(after(48 * HOUR), now)).toBe("2 d");
		expect(timeLeft(after(14 * HOUR + 39 * MIN), now)).toBe("14 h 39 min");
		expect(timeLeft(after(2 * HOUR), now)).toBe("2 h");
		expect(timeLeft(after(12 * MIN + 30_000), now)).toBe("12 min");
		expect(timeLeft(after(10_000), now)).toBe("1 min");
	});

	test("null when passed or unknown", () => {
		expect(timeLeft(after(-MIN), now)).toBeNull();
		expect(timeLeft(null, now)).toBeNull();
		expect(timeLeft("not a date", now)).toBeNull();
	});
});

describe("players", () => {
	test("one player, many players", () => {
		expect(players(1)).toBe("1 player");
		expect(players(57)).toBe("57 players");
	});
});

describe("raidEndsAt", () => {
	test("the next 00:00 UTC after the raid started", () => {
		const raid = {
			day: "2026-12-19",
			gamemode: "x1000",
			startedAt: "2026-12-19T00:01:00.085Z",
		};
		expect(raidEndsAt(raid)).toBe("2026-12-20T00:00:00.000Z");
		expect(raidEndsAt({ ...raid, startedAt: null })).toBe(
			"2026-12-20T00:00:00.000Z"
		);
		expect(raidEndsAt({ ...raid, day: "", startedAt: null })).toBeNull();
	});
});
