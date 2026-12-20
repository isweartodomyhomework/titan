import { describe, expect, test } from "bun:test";

import {
	breakdownOf,
	csvCell,
	type LegendBoardEntry,
	ledgerCsvHeader,
	ledgerCsvLine,
	mergeBoards,
	pageOf,
	placeOf,
	rankBoard,
	serverLabel,
	sortBoard,
	timelineOf,
} from "./stats-board";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";
const D = "76561198000000004";

const entry = (over: Partial<LegendBoardEntry> = {}): LegendBoardEntry => ({
	assists: 0,
	damage: 100,
	events: 1,
	firstAt: new Date("2026-12-19T10:00:00Z"),
	kills: 0,
	lastAt: new Date("2026-12-19T10:00:00Z"),
	legendKills: 0,
	steamId: A,
	ubers: 0,
	...over,
});

describe("rankBoard", () => {
	test("most damage first, ties share a rank, no damage left out", () => {
		const out = rankBoard([
			entry({ damage: 50, steamId: C }),
			entry({ damage: 300, steamId: A }),
			entry({ damage: 0, steamId: D }),
			entry({ damage: 50, steamId: B }),
			entry({ damage: 10, steamId: "76561198000000005" }),
		]);
		expect(out.map((e) => [e.steamId, e.rank])).toEqual([
			[A, 1],
			[B, 2],
			[C, 2],
			["76561198000000005", 4],
		]);
	});
});

describe("sortBoard", () => {
	const ranked = rankBoard([
		entry({
			damage: 300,
			kills: 1,
			lastAt: new Date("2026-12-19T09:00:00Z"),
			steamId: A,
		}),
		entry({
			damage: 200,
			kills: 9,
			lastAt: new Date("2026-12-19T11:00:00Z"),
			steamId: B,
		}),
		entry({
			damage: 100,
			kills: 9,
			lastAt: new Date("2026-12-19T10:00:00Z"),
			steamId: C,
		}),
	]);

	test("by kills, ties in damage rank", () => {
		expect(sortBoard(ranked, "kills", "desc").map((e) => e.steamId)).toEqual([
			B,
			C,
			A,
		]);
		expect(sortBoard(ranked, "kills", "asc").map((e) => e.steamId)).toEqual([
			A,
			B,
			C,
		]);
	});

	test("by last seen; the rank stays the damage rank", () => {
		const out = sortBoard(ranked, "lastAt", "desc");
		expect(out.map((e) => [e.steamId, e.rank])).toEqual([
			[B, 2],
			[C, 3],
			[A, 1],
		]);
	});

	test("damage ascending is the board upside down", () => {
		expect(sortBoard(ranked, "damage", "asc").map((e) => e.steamId)).toEqual([
			C,
			B,
			A,
		]);
	});
});

describe("pageOf and placeOf", () => {
	test("pages from 1", () => {
		const items = [1, 2, 3, 4, 5];
		expect(pageOf(items, 1, 2)).toEqual([1, 2]);
		expect(pageOf(items, 3, 2)).toEqual([5]);
		expect(pageOf(items, 4, 2)).toEqual([]);
	});

	test("a player's rank among the participants", () => {
		const ranked = rankBoard([
			entry({ damage: 5, steamId: A }),
			entry({ damage: 9, steamId: B }),
		]);
		expect(placeOf(ranked, A)).toMatchObject({
			entry: { rank: 2 },
			participants: 2,
		});
		expect(placeOf(ranked, C)).toBeNull();
	});
});

describe("mergeBoards", () => {
	test("a season sums each player's legends", () => {
		const out = mergeBoards([
			[
				entry({ damage: 100, kills: 2, steamId: A }),
				entry({ damage: 7, steamId: B }),
			],
			[
				entry({
					damage: 50,
					firstAt: new Date("2026-12-18T00:00:00Z"),
					kills: 1,
					lastAt: new Date("2026-12-20T00:00:00Z"),
					steamId: A,
				}),
			],
		]);
		const a = out.find((e) => e.steamId === A);
		expect(a).toMatchObject({
			damage: 150,
			events: 2,
			firstAt: new Date("2026-12-18T00:00:00Z"),
			kills: 3,
			lastAt: new Date("2026-12-20T00:00:00Z"),
		});
		expect(out.find((e) => e.steamId === B)?.damage).toBe(7);
	});

	test("the input boards are not changed", () => {
		const first = [entry({ damage: 1 })];
		mergeBoards([first, [entry({ damage: 2 })]]);
		expect(first).toEqual([entry({ damage: 1 })]);
	});
});

describe("timelineOf", () => {
	const at = (h: number) => new Date(Date.UTC(2026, 11, 19, h));

	test("oldest first, whole numbers", () => {
		const out = timelineOf(
			[
				{ _id: at(2), damage: 10.6, events: 2, healed: 3, players: 2 },
				{ _id: at(1), damage: 5, events: 1 },
			],
			"hour"
		);
		expect(out).toEqual({
			points: [
				{
					at: "2026-12-19T01:00:00.000Z",
					damage: 5,
					events: 1,
					healed: 0,
					orders: 0,
					players: 0,
				},
				{
					at: "2026-12-19T02:00:00.000Z",
					damage: 10,
					events: 2,
					healed: 3,
					orders: 0,
					players: 2,
				},
			],
			truncated: false,
			unit: "hour",
		});
	});

	test("one past the cap cuts the oldest and says so", () => {
		const out = timelineOf(
			[
				{ _id: at(3), damage: 3, events: 1 },
				{ _id: at(2), damage: 2, events: 1 },
				{ _id: at(1), damage: 1, events: 1 },
			],
			"hour",
			2
		);
		expect(out.truncated).toBe(true);
		expect(out.points.map((p) => p.damage)).toEqual([2, 3]);
	});
});

describe("breakdownOf", () => {
	test("most damage first, shares of the whole, unknown keys named", () => {
		const out = breakdownOf(
			[
				{ _id: "scout", damage: 25, events: 1 },
				{ _id: null, damage: 25, events: 3 },
				{ _id: "soldier", damage: 50, events: 2 },
			],
			(k) => k.toUpperCase(),
			2
		);
		expect(out.map(({ group: _, ...row }) => row)).toEqual([
			{ damage: 50, events: 2, key: "soldier", label: "SOLDIER", share: 0.5 },
			{ damage: 25, events: 1, key: "scout", label: "SCOUT", share: 0.25 },
		]);
	});

	test("an empty key is unknown", () => {
		const [row] = breakdownOf([{ _id: "", damage: 1, events: 1 }]);
		expect(row).toMatchObject({ key: null, label: "Unknown", share: 1 });
	});
});

describe("serverLabel", () => {
	test("number and region", () => {
		expect(serverLabel({ legacyId: 12, region: "SEA" })).toBe("#12 (SEA)");
		expect(serverLabel({ legacyId: "eu-3", region: "" })).toBe("#eu-3");
		expect(serverLabel({ region: "EU" })).toBe("Server (EU)");
		expect(
			serverLabel({ _id: "6b256a53e71ba60cc991f788", region: "SEA" })
		).toBe("#91f788 (SEA)");
		expect(serverLabel(null)).toBe("Server");
	});

	test("the list name, else the country over the default SEA", () => {
		expect(
			serverLabel({
				_id: "6b25711fe71ba60cc991fe4d",
				alias: " titan.tf US | MvM ",
				countryId: "US",
				region: "SEA",
			})
		).toBe("titan.tf US | MvM");
		expect(
			serverLabel({
				_id: "6b257238e71ba60cc991feb3",
				alias: "",
				countryId: "DE",
				region: "SEA",
			})
		).toBe("#91feb3 (DE)");
		const old = { countryId: "", legacyId: 7, region: "EU" };
		expect(serverLabel(old)).toBe("#7 (EU)");
	});
});

describe("CSV", () => {
	test("cells: numbers plain, text quoted when needed, formulas defused", () => {
		expect(csvCell(-12.5)).toBe("-12.5");
		expect(csvCell(null)).toBe("");
		expect(csvCell(Number.NaN)).toBe("");
		expect(csvCell("mvm_coaltown")).toBe("mvm_coaltown");
		expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
		expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
		expect(csvCell("-1+2")).toBe("'-1+2");
		expect(csvCell(new Date("2026-12-19T10:00:00Z"))).toBe(
			"2026-12-19T10:00:00.000Z"
		);
	});

	test("a ledger row in column order", () => {
		expect(ledgerCsvHeader()).toBe(
			"minute,steamId,userId,kind,code,amount,units,events,className,weapon,team,serverId,map,mode\r\n"
		);
		expect(
			ledgerCsvLine({
				amount: 240,
				className: "soldier",
				code: "boss_damage",
				events: 3,
				kind: "damage",
				map: "mvm_coaltown",
				minute: new Date("2026-12-19T10:00:00Z"),
				mode: "mvm",
				serverId: { toString: () => "0123456789abcdef01234567" },
				steamId: A,
				team: "red",
				units: 240,
				userId: null,
				weapon: "18",
			})
		).toBe(
			`2026-12-19T10:00:00.000Z,${A},,damage,boss_damage,240,240,3,soldier,18,red,0123456789abcdef01234567,mvm_coaltown,mvm\r\n`
		);
	});

	test("a heal has no player", () => {
		expect(
			ledgerCsvLine({
				amount: -2000,
				kind: "heal",
				minute: new Date("2026-12-19T10:00:00Z"),
				units: 1,
			})
		).toBe("2026-12-19T10:00:00.000Z,,,heal,,-2000,1,,,,,,,\r\n");
	});
});
