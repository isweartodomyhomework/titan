// Exchange rates of the day and the "raised" sum in US dollars
// (titantf/titan#954). Pure: no database, no network.
import { describe, expect, test } from "bun:test";

import { parseRates, type RateBook, rateOn, toUsdCents } from "./fx-rates";
import { type PaymentBucket, sumRaised } from "./raised";

const book: RateBook = {
	days: ["2026-12-01", "2026-12-04"],
	perUsd: new Map([
		["2026-12-01", new Map([["SGD", 1.25]])],
		[
			"2026-12-04",
			new Map([
				["SGD", 1.3],
				["EUR", 0.9],
			]),
		],
	]),
};

describe("rates of the day", () => {
	test("a day with no rate uses the latest day before it", () => {
		expect(rateOn(book, "SGD", "2026-12-03")).toBe(1.25);
		expect(rateOn(book, "SGD", "2026-12-06")).toBe(1.3);
		expect(rateOn(book, "EUR", "2026-12-02")).toBeNull();
		expect(rateOn(book, "SGD", "2026-11-30")).toBeNull();
	});

	test("USD passes through; other money at its day's rate; unknown → null", () => {
		expect(toUsdCents(book, 999, "usd", "2026-01-01")).toBe(999);
		expect(toUsdCents(book, 1000, "sgd", "2026-12-02")).toBe(800);
		expect(toUsdCents(book, 1000, "JPY", "2026-12-05")).toBeNull();
	});

	test("frankfurter replies: one day or a range, junk dropped", () => {
		expect(
			parseRates({ date: "2026-12-04", rates: { SGD: 1.3, bad: 2, EUR: -1 } })
		).toEqual(new Map([["2026-12-04", { SGD: 1.3 }]]));
		expect(
			parseRates({
				rates: {
					"2026-12-01": { SGD: 1.25 },
					"2026-12-02": {},
					nope: { SGD: 1 },
				},
			})
		).toEqual(new Map([["2026-12-01", { SGD: 1.25 }]]));
		expect(parseRates(null).size).toBe(0);
	});
});

describe("sumRaised", () => {
	test("every source in USD; money with no rate kept apart", () => {
		const buckets: PaymentBucket[] = [
			{ cents: 499, currency: "USD", day: "2026-12-02", source: "plus" },
			{ cents: 1000, currency: "SGD", day: "2026-12-02", source: "plus" },
			{ cents: 800, currency: "USD", day: "2026-12-05", source: "shop" },
			{ cents: 250, currency: "USD", day: "2026-12-05", source: "donations" },
			{ cents: 699, currency: "USD", day: "2026-12-06", source: "sponsors" },
			{ cents: 5000, currency: "JPY", day: "2026-12-06", source: "donations" },
		];
		expect(sumRaised(buckets, book)).toEqual({
			bySource: [
				{ cents: 1299, source: "plus" },
				{ cents: 800, source: "shop" },
				{ cents: 250, source: "donations" },
				{ cents: 699, source: "sponsors" },
			],
			cents: 3048,
			unconverted: [{ amountCents: 5000, currency: "JPY" }],
		});
	});
});
