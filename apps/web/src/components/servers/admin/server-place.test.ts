import { describe, expect, test } from "bun:test";

import { placeFlag, placeLine } from "./server-place";

const hk = {
	address: "20.24.1.2:27015",
	countryId: "HK",
	flagId: "",
	name: "titan.tf HK | MvM",
	region: "HK",
};

describe("placeLine", () => {
	test("country, then the address under a real name", () => {
		expect(placeLine(hk)).toBe("HK · 20.24.1.2:27015");
	});

	test("the region shows when it says more than the country", () => {
		expect(placeLine({ ...hk, countryId: "DE", region: "EU" })).toBe(
			"DE · EU · 20.24.1.2:27015"
		);
	});

	test("no address twice when the name is the address", () => {
		expect(placeLine({ ...hk, name: hk.address })).toBe("HK");
	});

	test("a server without a country keeps its region and a note", () => {
		expect(placeLine({ ...hk, countryId: "", region: "SEA" }, "hidden")).toBe(
			"SEA · 20.24.1.2:27015 · hidden"
		);
	});
});

describe("placeFlag", () => {
	test("its own flag first, else the country's", () => {
		expect(placeFlag({ countryId: "GB", flagId: "eu" })).toBe("eu");
		expect(placeFlag({ countryId: "DE", flagId: "" })).toBe("de");
		expect(placeFlag({ countryId: "", flagId: "" })).toBe("");
	});
});
