/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { NO_PACKS, serversEmptyText } from "./empty-states";

const SENTENCE = /^No content packs yet\. .+\.$/u;

test("the empty list text is a sentence", () => {
	expect(NO_PACKS).toMatch(SENTENCE);
});

describe("serversEmptyText", () => {
	test("no servers at all", () => {
		expect(serversEmptyText({ region: "all", total: 0 })).toBe(
			"No servers are online right now."
		);
	});

	test("servers exist but none match the search", () => {
		expect(serversEmptyText({ region: "all", total: 3 })).toBe(
			"No servers match your search."
		);
	});

	test("favorites keeps its hint", () => {
		expect(serversEmptyText({ region: "favorites", total: 0 })).toContain(
			"Star a server"
		);
	});
});
