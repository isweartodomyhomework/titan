import { describe, expect, test } from "bun:test";

import { placeOfHost, serverPlaceCode } from "./server-places";

describe("placeOfHost", () => {
	test("names the place of a known datacenter, in any case", () => {
		expect(placeOfHost("eastus")).toBe("VA");
		expect(placeOfHost(" GermanyWestCentral ")).toBe("DE");
		expect(placeOfHost("eastasia")).toBe("HK");
		expect(placeOfHost("fsn1")).toBe("DE");
	});

	test("is empty for an unknown datacenter", () => {
		expect(placeOfHost("canadacentral")).toBe("");
		expect(placeOfHost("constructor")).toBe("");
		expect(placeOfHost("")).toBe("");
	});

	test("names US places by state, so California stays CA", () => {
		expect(placeOfHost("westus")).toBe("CA");
		expect(placeOfHost("hil")).toBe("OR");
		expect(placeOfHost("ash")).toBe("VA");
	});
});

describe("serverPlaceCode", () => {
	test("is the registry country code when it is one", () => {
		expect(serverPlaceCode({ countryId: "VA", region: "US" })).toBe("VA");
		expect(serverPlaceCode({ countryId: "de", region: "EU" })).toBe("DE");
		expect(serverPlaceCode({ countryId: " HK ", region: "HK" })).toBe("HK");
	});

	test("falls back to the region", () => {
		expect(serverPlaceCode({ countryId: "", region: "US" })).toBe("US");
		expect(serverPlaceCode({ countryId: "Singapore", region: "SEA" })).toBe(
			"SEA"
		);
		expect(serverPlaceCode({ countryId: null, region: "eu" })).toBe("EU");
		expect(serverPlaceCode({ countryId: "", region: "" })).toBe("");
		expect(serverPlaceCode({})).toBe("");
	});
});
