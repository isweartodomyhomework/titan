/// <reference types="bun" />
// The update page's roster of seven: posters alone before the hunt, the
// hunt's own legends matched to their posters while it is on.
import { describe, expect, test } from "bun:test";
import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";

import { firstPick, rosterEntries } from "./legends-roster";
import { SEVEN } from "./legends-seven-data";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;

const legend = (slot: number, patch: Partial<Legend> = {}): Legend => ({
	art: null,
	beatenAt: null,
	className: null,
	finalBlow: null,
	health: 1000,
	maxHealth: 1000,
	name: SEVEN[slot - 1]?.name ?? `Legend ${slot}`,
	numeral: NUMERALS[slot - 1] ?? "I",
	power: "Jumps on rockets.",
	slot,
	status: "asleep",
	team: "red",
	top: [],
	wakesAt: "2026-12-20T12:00:00.000Z",
	weapons: [],
	...patch,
});

const hunt = (legends: Legend[]): LegendsHunt => ({
	allBeaten: false,
	endsAt: "2027-01-01T00:00:00.000Z",
	legends,
	open: true,
	season: 1,
});

describe("rosterEntries", () => {
	test("without a hunt: the seven posters, in order, none at the front", () => {
		const entries = rosterEntries(null);
		expect(entries.map((e) => e.name)).toEqual(SEVEN.map((s) => s.name));
		expect(entries.every((e) => e.live === null && e.poster)).toBe(true);
		expect(entries.some((e) => e.front)).toBe(false);
		expect(entries[0]?.classLabel).toBe("Medic");
	});

	test("with a hunt: slot order, posters matched by name, class from the poster when unknown", () => {
		const entries = rosterEntries(
			hunt([7, 3, 1, 2, 4, 5, 6].map((s) => legend(s)))
		);
		expect(entries.map((e) => e.numeral)).toEqual([...NUMERALS]);
		expect(entries[0]?.poster).toBe(SEVEN[0]?.poster ?? "");
		expect(entries[0]?.classLabel).toBe("Medic");
		expect(entries[1]?.seven?.id).toBe(SEVEN[1]?.id ?? "");
	});

	test("a legend with no poster uses its own https art, else none", () => {
		const entries = rosterEntries(
			hunt([
				legend(1, { art: "https://cdn.example/a.png", name: "Someone new" }),
				legend(2, { art: "http://cdn.example/b.png", name: "Another" }),
			])
		);
		expect(entries[0]?.poster).toBe("https://cdn.example/a.png");
		expect(entries[0]?.seven).toBeNull();
		expect(entries[0]?.classLabel).toBeNull();
		expect(entries[1]?.poster).toBeNull();
	});

	test("the target of the rotation's turn is at the front and picked first", () => {
		// 19 Dec 2026 runs I to VII: at 09:50 UTC it is III's turn.
		const entries = rosterEntries(
			hunt([
				legend(1, { status: "beaten" }),
				legend(2, { status: "awake" }),
				legend(3, { status: "awake" }),
				legend(4, { status: "awake" }),
			]),
			new Date("2026-12-19T09:50:00.000Z")
		);
		expect(entries.filter((e) => e.front).map((e) => e.numeral)).toEqual([
			"III",
		]);
		expect(firstPick(entries)).toBe("slot-3");
	});

	test("nobody awake: the first legend is picked first", () => {
		expect(firstPick(rosterEntries(hunt([legend(1), legend(2)])))).toBe(
			"slot-1"
		);
		expect(firstPick([])).toBeNull();
	});
});
