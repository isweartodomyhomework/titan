// Order codes and the Titan+ price in keys (pure: no database).
import { describe, expect, test } from "bun:test";

import { extractOrderCodes, generateOrderCode, isOrderCode } from "./code";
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
		expect(extractOrderCodes("no code here HYPE-0000-1111")).toEqual([]);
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
