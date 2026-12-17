import { describe, expect, test } from "bun:test";

import { bustBox } from "./bust-cut";

/** A picture with these solid rectangles ([left, top, right, bottom]). */
function picture(
	width: number,
	height: number,
	...solids: [number, number, number, number][]
): Uint8ClampedArray {
	const pixels = new Uint8ClampedArray(width * height * 4);
	for (const [left, top, right, bottom] of solids) {
		for (let y = top; y < bottom; y += 1) {
			for (let x = left; x < right; x += 1) {
				pixels[(y * width + x) * 4 + 3] = 255;
			}
		}
	}
	return pixels;
}

describe("the bust cut out of a whole figure", () => {
	test("is centred on the head, not on the body, with room over the hat", () => {
		// A head at x 60 to 80 on a body from 20 to 80, 200 tall.
		const box = bustBox(
			picture(100, 300, [60, 50, 80, 90], [20, 90, 80, 250]),
			100,
			300
		);
		expect(box).toEqual({ side: 92, x: 24, y: 39 });
	});

	test("a shorter figure gets a smaller cut that starts lower", () => {
		const tall = bustBox(picture(50, 200, [20, 0, 30, 200]), 50, 200);
		const short = bustBox(picture(50, 200, [20, 80, 30, 200]), 50, 200);
		expect(short?.side).toBeLessThan(tall?.side ?? 0);
		expect(short?.y).toBeGreaterThan(tall?.y ?? 0);
	});

	test("an empty picture has no bust", () => {
		expect(bustBox(picture(10, 10), 10, 10)).toBeNull();
	});
});
