import { describe, expect, test } from "bun:test";
import { contrastOnBlack, GAME_MIN_CONTRAST } from "./title-colour";
import {
	blendTitleGradient,
	DAILY_TITLE_GRADIENTS,
	formatTitleGradient,
	gameTitleGradient,
	mixTitleColours,
	parseTitleGradient,
	presetTitleGradient,
	TITAN_PLUS_GRADIENT,
	titleGradient,
	titleGradientColourAt,
	titleGradientOf,
	titleGradientStyle,
} from "./title-gradient";
import { DAILY_TITLE_IDS } from "./titles-catalog";

describe("title gradient specs (#1343)", () => {
	test("a spec reads back into the same gradient", () => {
		const gradient = parseTitleGradient("sweep 7 9effef #D1FFD6 FFF8AD");
		expect(gradient).toEqual({
			mode: "sweep",
			period: 7,
			stops: ["9EFFEF", "D1FFD6", "FFF8AD"],
		});
		expect(formatTitleGradient(gradient as never)).toBe(
			"sweep 7 9EFFEF D1FFD6 FFF8AD"
		);
		expect(parseTitleGradient("pulse 4.25 FF0000 00FF00")?.period).toBe(4.3);
	});

	test("anything else is no gradient", () => {
		for (const spec of [
			"",
			null,
			undefined,
			"FF0000",
			"sweep",
			"sweep 7 FF0000",
			"spin 7 FF0000 00FF00",
			"sweep fast FF0000 00FF00",
			"sweep 7 FF0000 nope",
			`sweep 7 ${"FF0000 ".repeat(9)}`,
		]) {
			expect(parseTitleGradient(spec)).toBeNull();
		}
	});

	test("the loop stays between 2 and 30 seconds", () => {
		expect(titleGradient("pulse", ["FF0000", "00FF00"], 0.5)?.period).toBe(2);
		expect(titleGradient("pulse", ["FF0000", "00FF00"], 99)?.period).toBe(30);
	});
});

describe("presets", () => {
	test("the Titan+ title keeps its seven stops and 7 s sweep", () => {
		expect(presetTitleGradient("plus")).toBe(TITAN_PLUS_GRADIENT);
		expect(TITAN_PLUS_GRADIENT.stops).toHaveLength(7);
		expect(TITAN_PLUS_GRADIENT.mode).toBe("sweep");
		expect(TITAN_PLUS_GRADIENT.period).toBe(7);
	});

	test("every title of the day has its own valid gradient", () => {
		const specs = new Set<string>();
		for (const id of DAILY_TITLE_IDS) {
			const gradient = presetTitleGradient(`leaderboard.daily.${id}`);
			expect(gradient).toBe(DAILY_TITLE_GRADIENTS[id]);
			const spec = formatTitleGradient(gradient as never);
			expect(parseTitleGradient(spec)).toEqual(gradient as never);
			specs.add(spec);
		}
		expect(specs.size).toBe(DAILY_TITLE_IDS.length);
	});

	test("every preset stop reads on black, so the game draws them as they are", () => {
		for (const gradient of [
			TITAN_PLUS_GRADIENT,
			...Object.values(DAILY_TITLE_GRADIENTS),
		]) {
			for (const stop of gradient.stops) {
				expect(contrastOnBlack(stop) ?? 0).toBeGreaterThanOrEqual(
					GAME_MIN_CONTRAST
				);
			}
			expect(gameTitleGradient(gradient)).toEqual(gradient);
		}
	});

	test("other keys have none; a title's own spec counts after the preset", () => {
		expect(presetTitleGradient("role.admin")).toBeNull();
		expect(presetTitleGradient("leaderboard.daily.nope")).toBeNull();
		expect(presetTitleGradient("leaderboard.region.sea")).toBeNull();
		expect(presetTitleGradient(null)).toBeNull();
		expect(titleGradientOf({ gradient: "pulse 5 FF0000 0000FF" })?.mode).toBe(
			"pulse"
		);
		expect(
			titleGradientOf({ gradient: "pulse 5 FF0000 0000FF", key: "plus" })
		).toBe(TITAN_PLUS_GRADIENT);
		expect(titleGradientOf({ gradient: "FF0000" })).toBeNull();
	});
});

describe("colours", () => {
	test("dark stops are lifted for the game", () => {
		const lifted = gameTitleGradient(
			titleGradient("sweep", ["000080", "FFFFFF"]) as never
		);
		expect(
			contrastOnBlack(lifted.stops[0] as string) ?? 0
		).toBeGreaterThanOrEqual(GAME_MIN_CONTRAST);
		expect(lifted.stops[1]).toBe("FFFFFF");
	});

	test("the game's colour at a time and a place across the word", () => {
		const g = titleGradient("sweep", ["FF0000", "0000FF"], 4) as never;
		expect(titleGradientColourAt(g, 0)).toBe("FF0000");
		expect(titleGradientColourAt(g, 2)).toBe("0000FF");
		expect(titleGradientColourAt(g, 1)).toBe("800080");
		expect(titleGradientColourAt(g, 4)).toBe("FF0000");
		// The right edge shows what the left edge showed half a loop before.
		expect(titleGradientColourAt(g, 2, 1)).toBe("FF0000");
		const pulse = titleGradient("pulse", ["FF0000", "0000FF"], 4) as never;
		expect(titleGradientColourAt(pulse, 2, 1)).toBe("0000FF");
	});

	test("a full gradient from a few picks", () => {
		expect(blendTitleGradient(["FF0000", "0000FF"], 4)).toEqual([
			"FF0000",
			mixTitleColours("FF0000", "0000FF", 0.5),
			"0000FF",
			mixTitleColours("0000FF", "FF0000", 0.5),
		]);
		expect(blendTitleGradient(["#00FF00"], 3)).toEqual([
			"00FF00",
			"00FF00",
			"00FF00",
		]);
		expect(blendTitleGradient(["nope"], 3)).toEqual([]);
		expect(mixTitleColours("FFFFFF", "FFFFFF", 0.5)).toBe("FFFFFF");
		expect(mixTitleColours("FF0000", "00FF00", 0)).toBe("FF0000");
		expect(mixTitleColours("FF0000", "00FF00", 1)).toBe("00FF00");
	});

	test("the site style closes the strip on the first stop", () => {
		const { className, style } = titleGradientStyle(TITAN_PLUS_GRADIENT);
		expect(className).toBe("title-gradient title-gradient--sweep");
		expect(style["--title-gradient"]).toBe(
			"linear-gradient(90deg, #9EFFEF, #D1FFD6, #FFF8AD, #A3EDFF, #BDBDFF, #FFB8EB, #FFDDA3, #9EFFEF)"
		);
		expect(style["--title-gradient-period"]).toBe("7s");
	});
});