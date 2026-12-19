/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { legendPicture } from "./boss";
import { DEFAULT_EVENT_BANNER, eventThumb } from "./events";

describe("event pictures (#977)", () => {
	test("an event with a banner shows its own", () => {
		expect(eventThumb({ banner: "https://cdn.titan.tf/e/1.webp" })).toBe(
			"https://cdn.titan.tf/e/1.webp"
		);
	});

	test("an event without a banner shows the shared default", () => {
		expect(eventThumb({ banner: "" })).toBe(DEFAULT_EVENT_BANNER);
		expect(eventThumb({ banner: "   " })).toBe(DEFAULT_EVENT_BANNER);
	});

	test("the default is a site file", () => {
		expect(DEFAULT_EVENT_BANNER).toBe("/events/default-banner.webp");
	});
});

describe("legend pictures (#977)", () => {
	test("the legend's own art first", () => {
		expect(
			legendPicture({ art: "https://cdn.titan.tf/l.webp", className: "spy" })
		).toBe("https://cdn.titan.tf/l.webp");
	});

	test("else its class portrait", () => {
		expect(legendPicture({ art: null, className: "spy" })).toBe(
			"/art/classes/spy-red.webp"
		);
	});

	test("else nothing (the tile shows its mark)", () => {
		expect(legendPicture({ art: null, className: null })).toBeNull();
	});
});
