// Scheduled Legends raids per server (#383): which events are raids on which
// Titan server, and the list one server gets. Addresses are from the
// documentation range 203.0.113.0/24.
//
// Run: bun test src/services/legends/raid-schedule.test.ts
import { describe, expect, test } from "bun:test";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { raidTagPolicy } from "../events/raid-tag";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { raidServerOf, raidsForServer, scheduledRaids } = await import(
	"./raid-schedule"
);

const HOUR = 3_600_000;
const NOW = new Date("2026-12-22T12:00:00Z");
const at = (ms: number) => new Date(NOW.getTime() + ms);
const unix = (d: Date) => Math.floor(d.getTime() / 1000);

const A = "203.0.113.5:27015";
const B = "203.0.113.9:27015";
const B2 = "203.0.113.9:27016";
const SERVERS = [
	{ address: A, name: "Titan | Multi-Mod #1" },
	{ address: B, name: "" },
	{ address: B2, name: "Titan | MvM #2" },
];

const event = (
	id: string,
	serverIp: string,
	start: number,
	end: number
) => ({
	_id: id,
	endAt: at(end),
	serverIp,
	startAt: at(start),
	title: `Raid ${id}`,
});

describe("raidServerOf", () => {
	test("an exact address, or a bare host only one server has", () => {
		expect(raidServerOf(A, SERVERS)?.address).toBe(A);
		expect(raidServerOf("203.0.113.5", SERVERS)?.address).toBe(A);
		// Two servers share this host: a bare host names neither.
		expect(raidServerOf("203.0.113.9", SERVERS)).toBeNull();
		expect(raidServerOf("198.51.100.1:27015", SERVERS)).toBeNull();
	});
});

describe("scheduledRaids", () => {
	test("Titan servers only, not ended, soonest first", () => {
		const raids = scheduledRaids(
			[
				event("c", B2, 3 * HOUR, 4 * HOUR),
				event("a", A, -HOUR, HOUR),
				event("gone", A, -3 * HOUR, -HOUR),
				event("elsewhere", "198.51.100.1:27015", HOUR, 2 * HOUR),
				event("b", B, HOUR, 2 * HOUR),
			],
			SERVERS,
			NOW
		);
		expect(raids.map((r) => r.id)).toEqual(["a", "b", "c"]);
		expect(raids[0]).toEqual({
			address: A,
			endsAt: unix(at(HOUR)),
			id: "a",
			server: "Titan | Multi-Mod #1",
			startsAt: unix(at(-HOUR)),
			title: "Raid a",
		});
		// No live report yet: the address names it.
		expect(raids[1]?.server).toBe(B);
	});

	test("an all-day raid runs 24 h; one with no end is left out", () => {
		const allDay = event("d", A, -2 * HOUR, -2 * HOUR);
		const noEnd = { ...event("e", A, HOUR, HOUR), endAt: null };
		const raids = scheduledRaids([allDay, noEnd], SERVERS, NOW);
		expect(raids.map((r) => r.id)).toEqual(["d"]);
		expect(raids[0]?.endsAt).toBe(unix(at(22 * HOUR)));
	});
});

describe("raidsForServer", () => {
	test("its own raids are kept, soonest first", () => {
		const others = Array.from({ length: 8 }, (_, i) =>
			event(`o${i}`, B2, (i + 1) * HOUR, (i + 2) * HOUR)
		);
		const mine = event("m", A, 20 * HOUR, 21 * HOUR);
		const raids = raidsForServer(
			scheduledRaids([...others, mine], SERVERS, NOW),
			A
		);
		expect(raids).toHaveLength(8);
		expect(raids.at(-1)?.id).toBe("m");
		expect(raids.at(-1)?.here).toBe(true);
		expect(raids.at(-1)?.address).toBe(A);
		expect(raids.filter((r) => r.here)).toHaveLength(1);
		expect(raids.map((r) => r.id).slice(0, 2)).toEqual(["o0", "o1"]);
	});
});

describe("raidTagPolicy", () => {
	test("staff set it; a player's is dropped or kept", () => {
		expect(raidTagPolicy(["Raid", "mge"], true)).toEqual(["Raid", "mge"]);
		expect(raidTagPolicy(["raid", "mge"], false)).toEqual(["mge"]);
		expect(raidTagPolicy(["mge"], false, ["raid"])).toEqual(["mge", "raid"]);
		expect(raidTagPolicy(["mge"], true, ["raid"])).toEqual(["mge"]);
	});
});
