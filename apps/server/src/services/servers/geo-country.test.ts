import { describe, expect, test } from "bun:test";

import { hostOf, parseCountry } from "./geo-country";

describe("hostOf (#951)", () => {
	test("strips the port from host:port, v6 and bare hosts", () => {
		expect(hostOf("203.0.113.7:27015")).toBe("203.0.113.7");
		expect(hostOf(" eu.example.org:27016 ")).toBe("eu.example.org");
		expect(hostOf("[2001:db8::1]:27015")).toBe("2001:db8::1");
		expect(hostOf("2001:db8::1")).toBe("2001:db8::1");
		expect(hostOf("203.0.113.7")).toBe("203.0.113.7");
		expect(hostOf("")).toBe("");
	});
});

describe("parseCountry (#951)", () => {
	test("reads a two-letter code from a good reply", () => {
		expect(parseCountry({ country_code: "hk", success: true })).toBe("HK");
		expect(parseCountry({ country_code: "DE", success: true })).toBe("DE");
	});

	test("anything else is no country", () => {
		for (const body of [
			null,
			"US",
			{ success: false, message: "404 not found" },
			{ country_code: "US" },
			{ country_code: "USA", success: true },
			{ country_code: 1, success: true },
		]) {
			expect(parseCountry(body)).toBeNull();
		}
	});
});
