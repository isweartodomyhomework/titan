/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { makeParticles, SEASONS, seasonById, seasonOn } from "./season";

/** Midday on a local date, as the launcher reads the player's own day. */
const on = (month: number, day: number, year = 2027) =>
	new Date(year, month - 1, day, 12);

const seasonAt = (month: number, day: number) =>
	seasonOn(on(month, day))?.id ?? null;

describe("seasonOn (Backstage's dates)", () => {
	test("Christmas snow is December up to the 30th", () => {
		expect(seasonAt(12, 1)).toBe("christmas");
		expect(seasonAt(12, 17)).toBe("christmas");
		expect(seasonAt(12, 30)).toBe("christmas");
		expect(seasonAt(11, 30)).toBeNull();
	});

	test("New Year's runs from 31 December to 2 January", () => {
		expect(seasonAt(12, 31)).toBe("new_year");
		expect(seasonAt(1, 1)).toBe("new_year");
		expect(seasonAt(1, 2)).toBe("new_year");
		expect(seasonAt(1, 3)).toBeNull();
	});

	test("Chinese New Year runs from 20 January to 18 February", () => {
		expect(seasonAt(1, 19)).toBeNull();
		expect(seasonAt(1, 20)).toBe("cny");
		expect(seasonAt(2, 13)).toBe("cny");
		expect(seasonAt(2, 15)).toBe("cny");
		expect(seasonAt(2, 18)).toBe("cny");
		expect(seasonAt(2, 19)).toBeNull();
	});

	test("Valentine's Day is 14 February only, inside Chinese New Year", () => {
		expect(seasonAt(2, 14)).toBe("valentine");
		const active = SEASONS.filter((s) => s.isActive(on(2, 14)));
		expect(active.map((s) => s.id)).toEqual(["valentine"]);
	});

	test("St. Patrick's Day beats Easter on 17 March", () => {
		expect(seasonAt(3, 14)).toBeNull();
		expect(seasonAt(3, 15)).toBe("easter");
		expect(seasonAt(3, 17)).toBe("st_patrick");
		expect(seasonAt(4, 25)).toBe("easter");
		expect(seasonAt(4, 26)).toBeNull();
	});

	test("Halloween is all of October", () => {
		expect(seasonAt(10, 1)).toBe("halloween");
		expect(seasonAt(10, 31)).toBe("halloween");
		expect(seasonAt(9, 30)).toBeNull();
		expect(seasonAt(11, 1)).toBeNull();
	});
});

describe("seasonById", () => {
	test("finds every season and nothing else", () => {
		for (const season of SEASONS) {
			expect(seasonById(season.id)).toBe(season);
		}
		expect(seasonById("summer")).toBeNull();
	});
});

describe("makeParticles", () => {
	const christmas = seasonById("christmas");
	const halloween = seasonById("halloween");

	test("snow is drawn, holidays fall as their emoji", () => {
		if (!(christmas && halloween)) {
			throw new Error("missing season");
		}
		expect(makeParticles(christmas, 5).every((p) => p.glyph === null)).toBe(
			true
		);
		expect(makeParticles(halloween, 5).every((p) => p.glyph === "🎃")).toBe(
			true
		);
	});

	test("sizes, places and speeds stay in range at both ends of chance", () => {
		if (!christmas) {
			throw new Error("missing season");
		}
		for (const value of [0, 0.999_999]) {
			const [p] = makeParticles(christmas, 1, () => value);
			expect(p).toBeDefined();
			if (!p) {
				continue;
			}
			expect(p.size).toBeGreaterThanOrEqual(christmas.minSize);
			expect(p.size).toBeLessThanOrEqual(christmas.maxSize);
			expect(p.left).toBeGreaterThanOrEqual(0);
			expect(p.left).toBeLessThan(100);
			expect(p.duration).toBeGreaterThanOrEqual(2);
			expect(p.duration).toBeLessThanOrEqual(5);
			expect(Math.abs(p.drift)).toBeLessThanOrEqual(50);
			expect(p.delay).toBeLessThanOrEqual(0);
			expect(-p.delay).toBeLessThanOrEqual(p.duration);
			expect(p.opacity).toBeGreaterThanOrEqual(0.35);
			expect(p.opacity).toBeLessThanOrEqual(1);
		}
	});

	test("makes as many as asked", () => {
		if (!christmas) {
			throw new Error("missing season");
		}
		expect(makeParticles(christmas, 40)).toHaveLength(40);
	});
});
