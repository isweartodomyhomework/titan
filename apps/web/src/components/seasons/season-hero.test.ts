import { describe, expect, test } from "bun:test";

import { titleFit } from "./season-hero";

/** The word's width in em, at the end of the `calc()`. */
const EMS = /\/ ([\d.]+)\)$/;

describe("titleFit: the Seasons title stays clear of the banner (#746)", () => {
	test("the longest word sets the size: the header less the banner's room", () => {
		expect(titleFit("Christmas Season")).toBe(
			"calc((100cqi - var(--crest-room, 100px)) / 7.20)"
		);
	});

	test("a longer word gets smaller type", () => {
		const ems = (name: string) => Number(titleFit(name).match(EMS)?.[1]);
		expect(ems("Thanksgiving")).toBeGreaterThan(ems("Christmas Season"));
		expect(ems("May  Day")).toBe(ems("May"));
	});

	test("an empty name never divides by zero", () => {
		expect(titleFit("")).toContain("/ 0.80)");
	});
});
