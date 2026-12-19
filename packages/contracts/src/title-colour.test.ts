import { describe, expect, test } from "bun:test";
import {
	contrastOnBlack,
	GAME_MIN_CONTRAST,
	liftForGame,
	relativeLuminance,
} from "./title-colour";

const channels = (hex: string): number[] => [
	Number.parseInt(hex.slice(0, 2), 16),
	Number.parseInt(hex.slice(2, 4), 16),
	Number.parseInt(hex.slice(4, 6), 16),
];

describe("liftForGame", () => {
	test("black becomes the darkest grey that reads on black", () => {
		expect(liftForGame("000000")).toBe("757575");
		expect(contrastOnBlack("757575")).toBeGreaterThanOrEqual(GAME_MIN_CONTRAST);
		expect(contrastOnBlack("747474")).toBeLessThan(GAME_MIN_CONTRAST);
	});

	test.each([
		["#7a1515", [220, 51, 51]],
		["#ac00e6", [189, 0, 253]],
	])("lifts %s near %p and keeps its hue", (input, near) => {
		const lifted = liftForGame(input);
		expect(lifted).not.toBeNull();
		const rgb = channels(lifted ?? "");
		for (const [index, value] of rgb.entries()) {
			expect(Math.abs(value - (near[index] ?? 0))).toBeLessThanOrEqual(4);
		}
		expect(contrastOnBlack(lifted ?? "")).toBeGreaterThanOrEqual(
			GAME_MIN_CONTRAST
		);
	});

	test("#7a1515 stays a pure red: green and blue match", () => {
		const [, g, b] = channels(liftForGame("7A1515") ?? "");
		expect(g).toBe(b);
	});

	test("white and readable colours come back unchanged", () => {
		expect(liftForGame("#ffffff")).toBe("FFFFFF");
		expect(liftForGame("e7b53b")).toBe("E7B53B");
	});

	test("refuses what is not a colour", () => {
		expect(liftForGame("red")).toBeNull();
		expect(liftForGame("#fff")).toBeNull();
		expect(contrastOnBlack("")).toBeNull();
	});

	test("luminance runs from black to white", () => {
		expect(relativeLuminance([0, 0, 0])).toBe(0);
		expect(relativeLuminance([255, 255, 255])).toBeCloseTo(1, 6);
	});
});
