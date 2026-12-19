import { describe, expect, test } from "bun:test";
import { LEGEND_POWERS } from "@hype/contracts/legends-hunt";

import { SEVEN } from "./legends-seven-data";

describe("the seven legends", () => {
	test("are seven, numbered I to VII in order", () => {
		expect(SEVEN.map((l) => l.numeral)).toEqual([
			"I",
			"II",
			"III",
			"IV",
			"V",
			"VI",
			"VII",
		]);
		expect(new Set(SEVEN.map((l) => l.id)).size).toBe(7);
	});

	test("stand on a team and say one real line", () => {
		for (const legend of SEVEN) {
			expect(["red", "blu"]).toContain(legend.team);
			expect(legend.stat.length).toBeGreaterThan(0);
			expect(legend.stat).not.toContain("\u2014");
		}
	});

	test("each legend has a class, a weapon and named items", () => {
		for (const legend of SEVEN) {
			expect(legend.weapons.length).toBeGreaterThan(0);
			for (const item of [...legend.weapons, ...legend.cosmetics]) {
				expect(item.name.length).toBeGreaterThan(0);
				expect(Number.isInteger(item.pick.defindex)).toBe(true);
			}
		}
	});

	test("each has a power in plain words", () => {
		for (const legend of SEVEN) {
			expect(legend.power.name.length).toBeGreaterThan(0);
			expect(legend.power.text.length).toBeGreaterThan(0);
			expect(legend.power.text.length).toBeLessThanOrEqual(200);
			expect(legend.power.text).not.toContain("\u2014");
		}
		expect(new Set(SEVEN.map((l) => l.power.name)).size).toBe(7);
	});

	test("each has its own power key from the contract", () => {
		for (const legend of SEVEN) {
			expect(LEGEND_POWERS).toContain(legend.powerKey);
			expect(legend.powerKey).not.toBe("none");
		}
		expect(new Set(SEVEN.map((l) => l.powerKey)).size).toBe(7);
		// The mimic keeps its own signature skill whatever power it borrows.
		expect(SEVEN.find((l) => l.numeral === "IV")?.powerKey).toBe("mimic");
	});

	test("Jun is the Medic, in the Vaccinator loadout under Hospitable Festivity", () => {
		const jun = SEVEN.find((l) => l.id === "jun");
		expect(jun?.cls).toBe("medic");
		expect(jun?.weapons.map((w) => w.pick.defindex)).toEqual([305, 998, 304]);
		expect(jun?.unusual).toBe(206);
		expect(jun?.power.name).toBe("Kritzkrieg");
	});

	test("Eightsheer is the Pyro under Purple Energy, the Salty Dog painted black", () => {
		const eightsheer = SEVEN.find((l) => l.id === "eightsheer");
		expect(eightsheer?.cls).toBe("pyro");
		expect(eightsheer?.cosmetics.map((c) => c.pick.defindex)).toEqual([
			611, 976, 30_305,
		]);
		expect(eightsheer?.cosmetics[0]?.pick).toEqual({
			defindex: 611,
			paint: 0x14_14_14,
			style: 1,
		});
		expect(eightsheer?.unusual).toBe(10);
	});

	test("paint, style and effect stay in what the game takes", () => {
		for (const legend of SEVEN) {
			expect(legend.weapons.length).toBeLessThanOrEqual(3);
			expect(legend.cosmetics.length).toBeLessThanOrEqual(3);
			for (const { pick } of legend.cosmetics) {
				const { paint, style } = pick;
				if (paint !== undefined) {
					expect(paint).toBeGreaterThanOrEqual(0);
					expect(paint).toBeLessThanOrEqual(0xff_ff_ff);
				}
				if (style !== undefined) {
					expect(style).toBeGreaterThanOrEqual(0);
					expect(style).toBeLessThanOrEqual(16);
				}
			}
			if (legend.unusual !== undefined) {
				expect(legend.unusual).toBeGreaterThan(0);
			}
		}
	});

	test("each legend has a poster cut-out and a short stamp", () => {
		for (const legend of SEVEN) {
			expect(legend.tag.length).toBeGreaterThan(0);
			expect(legend.tag.length).toBeLessThanOrEqual(18);
			expect(legend.poster).toBe(`/legends/seven/${legend.id}.webp`);
		}
	});
});
