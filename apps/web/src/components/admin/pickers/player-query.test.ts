/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { readPlayerQuery, steamId64Of } from "./player-query";

const GABEN = "76561197960287930";

describe("steamId64Of", () => {
	test("Steam2, Steam3 and SteamID64 give the same SteamID64", () => {
		expect(steamId64Of("STEAM_0:0:11101")).toBe(GABEN);
		expect(steamId64Of("STEAM_1:0:11101")).toBe(GABEN);
		expect(steamId64Of("[U:1:22202]")).toBe(GABEN);
		expect(steamId64Of("U:1:22202")).toBe(GABEN);
		expect(steamId64Of(` ${GABEN} `)).toBe(GABEN);
		expect(steamId64Of("STEAM_0:1:123")).toBe("76561197960265975");
		expect(steamId64Of("[U:1:246]")).toBe("76561197960265974");
	});

	test("short numbers, names and broken ids are not SteamIDs", () => {
		expect(steamId64Of("1234")).toBeNull();
		expect(steamId64Of("heavy")).toBeNull();
		expect(steamId64Of("STEAM_0:2:1")).toBeNull();
		expect(steamId64Of("[U:1:99999999999]")).toBeNull();
		expect(steamId64Of("76561197960287930123")).toBeNull();
		expect(steamId64Of("")).toBeNull();
	});
});

describe("readPlayerQuery", () => {
	test("any SteamID format is searchable at once", () => {
		for (const typed of ["STEAM_0:0:11101", "[U:1:22202]", GABEN]) {
			expect(readPlayerQuery(typed)).toEqual({
				hint: `SteamID ${GABEN}`,
				kind: "steam-id",
				searchable: true,
				steamId: GABEN,
			});
		}
	});

	test("profile links give the SteamID; custom links the name", () => {
		expect(
			readPlayerQuery(`https://steamcommunity.com/profiles/${GABEN}/`)
		).toMatchObject({ kind: "profile-link", searchable: true, steamId: GABEN });
		expect(readPlayerQuery("steamcommunity.com/id/gaben")).toMatchObject({
			kind: "vanity-link",
			searchable: true,
			steamId: null,
		});
	});

	test("names need two characters", () => {
		expect(readPlayerQuery("h")).toMatchObject({
			kind: "name",
			searchable: false,
		});
		expect(readPlayerQuery("he")).toMatchObject({
			hint: 'Names starting with "he"',
			kind: "name",
			searchable: true,
		});
	});

	test("empty text and other sites give nothing", () => {
		expect(readPlayerQuery("   ")).toBeNull();
		expect(readPlayerQuery("https://example.com/profiles/1")).toBeNull();
	});
});
