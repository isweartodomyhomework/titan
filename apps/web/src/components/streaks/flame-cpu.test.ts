import { describe, expect, test } from "bun:test";

import {
	type CpuFlame,
	flameEmbers,
	gridWidth,
	paintFlame,
} from "@/components/streaks/flame-cpu";
import { FLAME_BOX, parseColor } from "@/components/streaks/flame-renderer";
import { streakFlame } from "@/components/streaks/streak-tiers";

const WIDTH = 48;
const AVATAR = WIDTH / (1 + FLAME_BOX.side * 2);
const PLACE = {
	radius: AVATAR / 2,
	x: WIDTH / 2,
	y: (FLAME_BOX.above + 0.5) * AVATAR,
};
const BLUE: [number, number, number] = [0.27, 0.56, 0.94];

function paint(over: Partial<CpuFlame> = {}) {
	const pixels = new Uint8ClampedArray(WIDTH * WIDTH * 4);
	const look = streakFlame("high");
	if (!look) {
		throw new Error("no look");
	}
	paintFlame(pixels, WIDTH, WIDTH, PLACE, {
		color: BLUE,
		light: false,
		look,
		seed: 7.31,
		time: 12,
		...over,
	});
	return pixels;
}

const alphaAt = (pixels: Uint8ClampedArray, x: number, y: number) =>
	pixels[(Math.round(y) * WIDTH + Math.round(x)) * 4 + 3] ?? 0;

/** The topmost row with real fire in it, as avatar radii above the centre. */
function reach(pixels: Uint8ClampedArray) {
	for (let i = 3; i < pixels.length; i += 4) {
		if ((pixels[i] ?? 0) > 128) {
			return (PLACE.y - Math.floor(i / 4 / WIDTH)) / PLACE.radius;
		}
	}
	return 0;
}

describe("the flame without WebGL", () => {
	test("it burns above the avatar, not under it or at the edges", () => {
		const pixels = paint();
		expect(alphaAt(pixels, PLACE.x, PLACE.y - PLACE.radius * 1.1)).toBe(255);
		// The last row lies behind the avatar; beside it at most the soft glow.
		expect(
			alphaAt(pixels, PLACE.x - PLACE.radius * 1.3, WIDTH - 1)
		).toBeLessThan(16);
		expect(alphaAt(pixels, 0, PLACE.y - PLACE.radius)).toBe(0);
		expect(alphaAt(pixels, PLACE.x, 0)).toBe(0);
	});

	test("it moves: frames 100 ms apart differ", () => {
		const now = paint();
		const next = paint({ time: 12.1 });
		let moved = 0;
		for (let i = 3; i < now.length; i += 4) {
			if (Math.abs((now[i] ?? 0) - (next[i] ?? 0)) > 40) {
				moved += 1;
			}
		}
		expect(moved).toBeGreaterThan(20);
	});

	test("it is far more than a faint glow, at every height", () => {
		for (const intensity of ["low", "medium", "high", "max"] as const) {
			const look = streakFlame(intensity);
			expect(look).not.toBeNull();
			if (look) {
				expect(reach(paint({ look }))).toBeGreaterThan(1.3);
			}
		}
	});

	test("it wears the tier colour", () => {
		const pixels = paint();
		let red = 0;
		let blue = 0;
		for (let i = 0; i < pixels.length; i += 4) {
			red += (pixels[i] ?? 0) * (pixels[i + 3] ?? 0);
			blue += (pixels[i + 2] ?? 0) * (pixels[i + 3] ?? 0);
		}
		expect(blue).toBeGreaterThan(red * 1.2);
	});

	test("embers stay on the canvas, as many as the look has", () => {
		const look = streakFlame("max");
		if (!look) {
			throw new Error("no look");
		}
		for (let time = 0; time < 40; time += 0.7) {
			const embers = flameEmbers(PLACE, {
				color: BLUE,
				light: true,
				look,
				seed: 21.93,
				time,
			});
			expect(embers).toHaveLength(look.sparks);
			for (const ember of embers) {
				expect(ember.alpha).toBeGreaterThanOrEqual(0);
				expect(ember.alpha).toBeLessThanOrEqual(1);
				expect(ember.x).toBeGreaterThan(0);
				expect(ember.x).toBeLessThan(WIDTH);
			}
		}
	});

	test("the grid stays small on a big avatar", () => {
		expect(gridWidth(20)).toBe(24);
		expect(gridWidth(68)).toBe(48);
		expect(gridWidth(480)).toBe(72);
	});
});

describe("parseColor", () => {
	test("reads what browsers compute", () => {
		expect(parseColor("rgb(255, 0, 51)")).toEqual([1, 0, 0.2]);
		expect(parseColor("color(srgb 0.25 0.5 1)")).toEqual([0.25, 0.5, 1]);
		expect(parseColor("color(srgb 1 1e-7 -0.1 / 0.5)")).toEqual([1, 1e-7, 0]);
	});

	test("anything else burns orange", () => {
		expect(parseColor("")).toEqual([1, 0.31, 0]);
		expect(parseColor("oklch(0.6 0.1 20)")).toEqual([1, 0.31, 0]);
	});
});
