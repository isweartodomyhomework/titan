/// <reference types="bun" />
// The home page's hunt card: the legend on the stage is the boss card's pick,
// drawn as one of the seven, with the seven marks in slot order.
import { describe, expect, test } from "bun:test";
import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";
import { rotationTurnAt } from "@hype/contracts/legends-rotation";

import { huntCardPick } from "./legends-hunt-card-pick";
import { SEVEN } from "./legends-seven-data";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;
const NOW = Date.parse("2026-12-19T12:30:00.000Z");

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

const hunt = (legends: Legend[], allBeaten = false): LegendsHunt => ({
	allBeaten,
	endsAt: "2027-01-01T00:00:00.000Z",
	legends,
	open: true,
	season: 1,
});

const seven = (patch: (slot: number) => Partial<Legend>) =>
	[1, 2, 3, 4, 5, 6, 7].map((slot) => legend(slot, patch(slot)));

describe("huntCardPick", () => {
	test("no hunt, or every legend beaten: no card", () => {
		expect(huntCardPick(null, NOW)).toBeNull();
		const done = seven(() => ({ health: 0, status: "beaten" }));
		expect(huntCardPick(hunt(done, true), NOW)).toBeNull();
	});

	test("the awake legend is the target, its mark is the stage", () => {
		const turn = rotationTurnAt(new Date(NOW)).slot;
		const awake = turn === 3 ? 4 : 3;
		const pick = huntCardPick(
			hunt(
				seven((slot) => {
					if (slot === awake) {
						return { status: "awake" };
					}
					return slot === 1 ? { status: "beaten" } : {};
				})
			),
			NOW
		);
		expect(pick?.state).toBe("target");
		expect(pick?.seven.name).toBe(SEVEN[awake - 1]?.name);
		expect(pick?.name).toBe(`${SEVEN[awake - 1]?.name} is the target`);
		expect(pick?.kicker).toBe("Legend hunt · 1 of 7 beaten");
		expect(pick?.marks.map((m) => m.state)).toEqual(
			[1, 2, 3, 4, 5, 6, 7].map((slot) => {
				if (slot === awake) {
					return "stage";
				}
				return slot === 1 ? "beaten" : "asleep";
			})
		);
	});

	test("the turn's legend beaten: it stays on the stage as beaten", () => {
		const turn = rotationTurnAt(new Date(NOW)).slot;
		const other = turn === 7 ? 6 : 7;
		const pick = huntCardPick(
			hunt(
				seven((slot) => {
					if (slot === turn) {
						return { health: 0, status: "beaten" };
					}
					return slot === other ? { status: "awake" } : {};
				})
			),
			NOW
		);
		expect(pick?.state).toBe("defeated");
		expect(pick?.legend.slot).toBe(turn);
		expect(pick?.name).toBe(`${SEVEN[turn - 1]?.name} is beaten`);
	});

	test("none awake yet: the next to wake, with when", () => {
		const pick = huntCardPick(hunt(seven(() => ({}))), NOW);
		expect(pick?.state).toBe("next");
		expect(pick?.legend.slot).toBe(1);
		expect(pick?.name).toBe(`${SEVEN[0]?.name} wakes in 24 h`);
		expect(pick?.go).toBe("See the hunt");
	});

	test("a legend the seven do not know: no card", () => {
		const pick = huntCardPick(
			hunt(seven((slot) => (slot === 1 ? { name: "Somebody else" } : {}))),
			NOW
		);
		expect(pick).toBeNull();
	});
});
