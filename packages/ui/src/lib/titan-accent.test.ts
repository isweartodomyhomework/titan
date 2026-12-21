/// <reference types="bun" />
// The accent gradient lives twice: as CSS tokens (styles/titan-accent.css)
// and as constants for SVG art (titan-accent.ts). Both must stay Ryu's Pro
// plan badge gradient (#1159).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	TITAN_ACCENT_ANGLE,
	TITAN_ACCENT_GRADIENT,
	TITAN_ACCENT_INK,
	TITAN_ACCENT_STOPS,
	titanAccentLine,
} from "./titan-accent";

const css = readFileSync(
	new URL("../styles/titan-accent.css", import.meta.url),
	"utf8"
);

describe("titan accent", () => {
	test("is the Ryu Pro badge gradient", () => {
		expect(TITAN_ACCENT_GRADIENT).toBe(
			"linear-gradient(15deg, #9effef 0%, #d1ffd6 17%, #fff8ad 34%, #a3edff 51%, #bdbdff 68%, #ffb8eb 85%, #ffdda3 100%)"
		);
	});

	test("CSS tokens match the constants", () => {
		TITAN_ACCENT_STOPS.forEach((stop, i) => {
			expect(css).toContain(`--titan-accent-${i + 1}: ${stop.color};`);
			expect(css).toContain(
				`var(--titan-accent-${i + 1}) ${Math.round(stop.at * 100)}%`
			);
		});
		expect(css).toContain(`--titan-accent-angle: ${TITAN_ACCENT_ANGLE}deg;`);
		expect(css).toContain(`--titan-accent-ink: ${TITAN_ACCENT_INK};`);
	});

	test("SVG line runs up and slightly right through the box centre", () => {
		const line = titanAccentLine(0, 0, 100, 40);
		expect(line.y2).toBeLessThan(line.y1);
		expect(line.x2).toBeGreaterThan(line.x1);
		expect((line.x1 + line.x2) / 2).toBeCloseTo(50);
		expect((line.y1 + line.y2) / 2).toBeCloseTo(20);
	});
});
