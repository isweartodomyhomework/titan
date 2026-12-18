/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { parseLauncherPings } from "./launcher-pings";

describe("parseLauncherPings (#942)", () => {
	test("keeps numbers and nulls, rounds the ms", () => {
		expect(
			parseLauncherPings({
				at: 1,
				servers: { "20.205.106.123:27015": 41.6, "4.157.253.62:27015": null },
			})
		).toEqual({
			at: 1,
			servers: { "20.205.106.123:27015": 42, "4.157.253.62:27015": null },
		});
	});

	test("drops readings that are not a round trip", () => {
		expect(
			parseLauncherPings({
				at: 1,
				servers: { a: "12", b: -1, c: Number.NaN, d: 7 },
			})
		).toEqual({ at: 1, servers: { d: 7 } });
	});

	test("anything else is no launcher", () => {
		for (const value of [
			undefined,
			null,
			5,
			"x",
			{},
			{ at: 1 },
			{ servers: {} },
		]) {
			expect(parseLauncherPings(value)).toBeNull();
		}
	});
});
