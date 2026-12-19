import { describe, expect, test } from "bun:test";

import type { LiveEvents, LiveRaid } from "./live-events";
import {
	countLabel,
	endsLine,
	goalShown,
	legendJoinServer,
	liveCount,
	metaLine,
	nextLine,
	raidMeta,
	raidServers,
	timeLeft,
} from "./live-events";
import { mockLiveEvents, noLiveEvents } from "./mock-live";
import { mockServers } from "./mock-servers";
import type { Server } from "./types";

const MIN = 60_000;
const HOUR = 60 * MIN;
const now = Date.parse("2026-12-19T09:21:00Z");
const after = (ms: number) => new Date(now + ms).toISOString();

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

	test("the next legend alone shows no card", () => {
		expect(liveCount({ ...noLiveEvents, next: mockLiveEvents.next })).toBe(0);
	});
});

describe("goalShown", () => {
	test("one decimal, between 0 and 100", () => {
		expect(goalShown(20.561_862)).toBe(20.6);
		expect(goalShown(140)).toBe(100);
		expect(goalShown(-1)).toBe(0);
	});
});

describe("timeLeft", () => {
	test("days and hours, hours and minutes, then minutes (as the site)", () => {
		expect(timeLeft(after(86 * HOUR + 5 * MIN), now)).toBe("3 d 14 h");
		expect(timeLeft(after(48 * HOUR), now)).toBe("2 d");
		expect(timeLeft(after(14 * HOUR + 39 * MIN), now)).toBe("14 h 39 min");
		expect(timeLeft(after(2 * HOUR), now)).toBe("2 h");
		expect(timeLeft(after(12 * MIN + 30_000), now)).toBe("13 min");
		expect(timeLeft(after(10_000), now)).toBe("1 min");
	});

	test("null when passed or unknown", () => {
		expect(timeLeft(after(-MIN), now)).toBeNull();
		expect(timeLeft(after(0), now)).toBeNull();
		expect(timeLeft(null, now)).toBeNull();
		expect(timeLeft("not a date", now)).toBeNull();
	});
});

describe("meta lines", () => {
	test("countLabel", () => {
		expect(countLabel(1, "player")).toBe("1 player");
		expect(countLabel(57, "player")).toBe("57 players");
		expect(countLabel(12_345, "player")).toBe("12.3K players");
	});

	test("missing parts are left out, never 'soon'", () => {
		expect(metaLine(["a", null, "b"])).toBe("a · b");
		expect(metaLine([null, null])).toBe("");
		expect(endsLine(after(2 * HOUR), now)).toBe("ends in 2 h");
		expect(endsLine(after(-MIN), now)).toBeNull();
		expect(endsLine(null, now)).toBeNull();
	});

	test("next legend", () => {
		const next = { name: "Leeroy", numeral: "V", wakesAt: after(4 * HOUR) };
		expect(nextLine(next, now)).toBe("Next legend in 4 h");
		expect(nextLine({ ...next, wakesAt: after(-MIN) }, now)).toBeNull();
		expect(nextLine(null, now)).toBeNull();
	});
});

describe("raidMeta", () => {
	const raid: LiveRaid = {
		endsAt: after(14 * HOUR + 39 * MIN),
		gamemode: "x1000",
		multiplier: 2,
		servers: 5,
	};

	test("multiplier, servers and time left", () => {
		expect(raidMeta(raid, 0, now)).toBe(
			"2X gems and XP on 5 servers · ends in 14 h 39 min"
		);
		expect(raidMeta(raid, 1, now)).toBe(
			"2X gems and XP on 1 server · ends in 14 h 39 min"
		);
	});

	test("drops the parts it does not know", () => {
		expect(raidMeta({ ...raid, endsAt: null }, 0, now)).toBe(
			"2X gems and XP on 5 servers"
		);
		expect(raidMeta({ ...raid, servers: 0 }, 0, now)).toBe(
			"2X gems and XP · ends in 14 h 39 min"
		);
		expect(raidMeta({ ...raid, multiplier: null }, 0, now)).toBe(
			"On 5 servers · ends in 14 h 39 min"
		);
		expect(
			raidMeta({ ...raid, endsAt: null, multiplier: null, servers: 0 }, 0, now)
		).toBe("");
	});
});

describe("Join servers", () => {
	const byId = (id: string) => mockServers.find((s) => s.serverId === id);

	test("the legend joins the busiest MvM server with a free seat", () => {
		// sea1 (MvM) is full, sea3 (MvM) has seats; sea4 is busier but not MvM.
		expect(legendJoinServer(mockServers, [])?.serverId).toBe("sea3");
	});

	test("no MvM server with a seat hides Join", () => {
		const full = mockServers.filter((s) => s.serverId !== "sea3");
		expect(legendJoinServer(full, [])).toBeNull();
		expect(legendJoinServer([], [])).toBeNull();
	});

	test("raid servers are the ones up and running the raid", () => {
		expect(raidServers(mockServers).map((s) => s.serverId)).toEqual([
			"sea1",
			"sea3",
		]);
		const down = { ...byId("sea3"), live: false } as Server;
		expect(raidServers([down])).toEqual([]);
		const older = { ...byId("sea4"), dailyRaid: undefined } as Server;
		expect(raidServers([older])).toEqual([]);
	});
});
