// Order codes and the Titan+ price in keys (pure: no database).
import { describe, expect, test } from "bun:test";

import {
	extractOrderCodes,
	generateOrderCode,
	isOrderCode,
	looksLikeOrderCode,
} from "./code";
import {
	priceInKeys,
	type TradebotConfig,
	tradebotConfigFromEnv,
} from "./config";

const config: TradebotConfig = {
	...tradebotConfigFromEnv({}),
	keysPerMonth: 2,
	keysPerYear: 20,
};

describe("codes & pricing", () => {
	test("generated codes are canonical and extracted from free text", () => {
		const code = generateOrderCode();
		expect(isOrderCode(code)).toBe(true);
		const loose = code.toLowerCase().replaceAll("-", " ");
		expect(extractOrderCodes(`hi! my code: ${loose} thanks`)).toEqual([code]);
		expect(code).toStartWith("TITAN-");
		expect(extractOrderCodes("no code here TITAN-0000-1111")).toEqual([]);
	});

	test("orders from before the rename keep their code", () => {
		expect(isOrderCode("HYPE-K7Q2-M9XA")).toBe(true);
		expect(extractOrderCodes("hype k7q2 m9xa")).toEqual(["HYPE-K7Q2-M9XA"]);
	});

	test.each([
		"TITAN-0000-1111",
		"titan-k7q2",
		"HYPE-K7Q2-M9X",
		"K7Q2-M9XA",
		"k7q2m9xa",
	])("%s may be a mistyped code, so it is no gift", (message) => {
		expect(looksLikeOrderCode(message)).toBe(true);
	});

	test.each([
		"",
		"a gift for titan.tf",
		"enjoy the hats!",
		"gg 2026",
		"thank you so much for the servers",
	])("%p is plain text", (message) => {
		expect(looksLikeOrderCode(message)).toBe(false);
	});

	test("yearly price for every full year; price never drops when months grow", () => {
		expect(priceInKeys(1, config)).toBe(2);
		expect(priceInKeys(3, config)).toBe(6);
		expect(priceInKeys(12, config)).toBe(20);
		expect(priceInKeys(12, { ...config, keysPerYear: null })).toBe(24);
		// shipped defaults: 1/month, 10/year → 11 months no longer cost more than 12
		const shipped = { ...config, keysPerMonth: 1, keysPerYear: 10 };
		expect(priceInKeys(11, shipped)).toBeLessThanOrEqual(
			priceInKeys(12, shipped)
		);
		expect(priceInKeys(24, shipped)).toBe(20);
		for (const c of [
			config,
			shipped,
			{ ...config, keysPerMonth: 2, keysPerYear: 10 },
			{ ...config, keysPerYear: null },
		]) {
			for (let m = 1; m < 36; m += 1) {
				expect(priceInKeys(m + 1, c)).toBeGreaterThanOrEqual(priceInKeys(m, c));
				expect(priceInKeys(m, c)).toBeLessThanOrEqual(m * c.keysPerMonth);
			}
		}
		// a yearly "discount" that is not cheaper than 12 months is ignored
		expect(
			tradebotConfigFromEnv({
				TITAN_PLUS_KEYS_PER_MONTH: 1,
				TITAN_PLUS_KEYS_PER_YEAR: 15,
			}).keysPerYear
		).toBeNull();
	});
});
