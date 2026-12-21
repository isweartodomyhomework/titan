import { describe, expect, test } from "bun:test";

import {
	costProgress,
	countryByServer,
	publicServerName,
	splitByServer,
} from "./costs";
import { regionCountry } from "./game-machines";

describe("costProgress (#954)", () => {
	test("no real monthly cost: nothing to show, no goal", () => {
		for (const cost of [null, 0, -5, Number.NaN]) {
			expect(costProgress(49.5, cost)).toEqual({
				available: false,
				goal: 0,
				goalCents: 0,
				percent: 0,
				width: 0,
			});
		}
	});

	test("a real cost: raised against it, bar clamped to 5..100", () => {
		expect(costProgress(25, 100)).toEqual({
			available: true,
			goal: 100,
			goalCents: 10_000,
			percent: 25,
			width: 25,
		});
		expect(costProgress(1, 100).width).toBe(5);
		expect(costProgress(300, 100)).toMatchObject({ percent: 300, width: 100 });
	});
});

describe("per-server breakdown (#954)", () => {
	test("a machine's cost is split between its game servers, odd cents to the first", () => {
		const { perServer, unmatched } = splitByServer([
			{ cents: 1001, serverIds: ["a", "b", "a"] },
			{ cents: 300, serverIds: ["b"] },
			{ cents: 250, serverIds: [] },
			{ cents: null, serverIds: null },
		]);
		expect(Object.fromEntries(perServer)).toEqual({ a: 501, b: 800 });
		expect(unmatched).toBe(250);
	});

	test("a server's country comes from its machine's Azure region", () => {
		const countries = countryByServer([
			{ location: "eastus", serverIds: ["va"] },
			{ location: "malaysiawest", serverIds: ["my", "va"] },
			{ location: "somewhere-new", serverIds: ["x"] },
			{ location: null, serverIds: null },
		]);
		expect(Object.fromEntries(countries)).toEqual({ my: "MY", va: "US" });
		expect(regionCountry(" EastAsia ")).toBe("HK");
		expect(regionCountry(undefined)).toBe("");
	});

	test("a public name never shows an address", () => {
		expect(publicServerName("Titan Payload", "x")).toBe("Titan Payload");
		expect(publicServerName("203.0.113.7:27015", "Titan | Payload")).toBe(
			"Titan | Payload"
		);
		expect(publicServerName("play.titan.tf:27016", " ")).toBe("Game server");
		expect(publicServerName(null, undefined)).toBe("Game server");
	});
});
