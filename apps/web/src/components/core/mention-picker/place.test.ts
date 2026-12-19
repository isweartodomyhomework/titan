import { describe, expect, test } from "bun:test";

import { placeList } from "@/components/core/mention-picker/place";

const LIST = { height: 240, width: 288 };
const DESKTOP = { height: 800, left: 0, top: 0, width: 400 };

describe("the @ picker's place (#770)", () => {
	test("it opens under the caret when there is room", () => {
		const caret = { bottom: 120, left: 50, top: 100 };
		expect(placeList(caret, DESKTOP, LIST)).toEqual({
			left: 50,
			maxHeight: 240,
			side: "below",
			top: 126,
			width: 288,
		});
	});

	test("over a phone keyboard it goes above the caret, on screen", () => {
		// What the keyboard leaves: the top 300 px of a narrow phone.
		const screen = { height: 300, left: 0, top: 0, width: 360 };
		const caret = { bottom: 270, left: 300, top: 250 };
		expect(placeList(caret, screen, LIST)).toEqual({
			left: 64,
			maxHeight: 236,
			side: "above",
			top: 244,
			width: 288,
		});
	});

	test("it follows the visible part of a scrolled page", () => {
		const screen = { height: 300, left: 0, top: 200, width: 360 };
		const caret = { bottom: 280, left: 20, top: 260 };
		const place = placeList(caret, screen, LIST);
		expect(place.side).toBe("below");
		expect(place.top).toBe(286);
		expect(place.top + place.maxHeight).toBeLessThanOrEqual(500);
	});

	test("chat asks for above, and gets below when the top is full", () => {
		const low = { bottom: 740, left: 16, top: 700 };
		expect(placeList(low, DESKTOP, LIST, "above")).toMatchObject({
			side: "above",
			top: 694,
		});
		const high = { bottom: 60, left: 16, top: 30 };
		expect(placeList(high, DESKTOP, LIST, "above")).toMatchObject({
			side: "below",
			top: 66,
		});
	});

	test("a small screen narrows the list", () => {
		const screen = { height: 600, left: 0, top: 0, width: 200 };
		const caret = { bottom: 20, left: 150, top: 0 };
		const place = placeList(caret, screen, LIST);
		expect(place.width).toBe(184);
		expect(place.left).toBe(8);
	});
});
