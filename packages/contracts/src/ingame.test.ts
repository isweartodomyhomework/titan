import { describe, expect, test } from "bun:test";

import { asksIngame, isIngame } from "./ingame";

const CHROME =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const OVERLAY =
	"Mozilla/5.0 (Windows; U; Windows NT 10.0; en-US; Valve Steam GameOverlay/1733265492) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.6478.183 Safari/537.36";

describe("isIngame", () => {
	test("an ordinary browser is not the game's panel", () => {
		expect(isIngame({ userAgent: CHROME })).toBe(false);
		expect(isIngame({})).toBe(false);
		expect(isIngame({ cookie: "0", param: "0", userAgent: null })).toBe(false);
	});

	test("a Source game's own panel is", () => {
		expect(isIngame({ userAgent: "x Valve Source Client/440 y" })).toBe(true);
	});

	test("the Steam client and overlay keep the ordinary site", () => {
		for (const userAgent of [
			OVERLAY,
			"x Valve Steam Client/default/1",
			"x Valve Client/default/1",
		]) {
			expect(isIngame({ userAgent })).toBe(false);
			expect(isIngame({ cookie: "1", userAgent })).toBe(true);
		}
	});

	test("the cookie and ?ingame=1 mark any browser", () => {
		expect(isIngame({ cookie: "1", userAgent: CHROME })).toBe(true);
		expect(isIngame({ param: "1", userAgent: CHROME })).toBe(true);
	});

	test("only ?ingame=1 asks for it", () => {
		expect(asksIngame("1")).toBe(true);
		expect(asksIngame("true")).toBe(false);
		expect(asksIngame(null)).toBe(false);
	});
});
