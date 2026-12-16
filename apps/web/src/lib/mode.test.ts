/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	DEFAULT_LOOK,
	depthFromAccount,
	lookAttributes,
	parseLook,
	serializeLook,
} from "@/lib/accent";
import { MODES, modeFromAccount, modeOf, settle } from "./mode";

describe("appearance modes", () => {
	test("each mode reads back as itself", () => {
		for (const mode of MODES) {
			const theme = mode.theme === "system" ? undefined : mode.theme;
			expect(modeOf(theme, mode.depth)).toBe(mode.id);
			expect(modeFromAccount(mode.id)).toBe(mode);
		}
	});

	test("Classic Titan is the dark theme on the classic depth, account 4", () => {
		expect(modeOf("dark", "classic")).toBe("classic");
		expect(modeOf("system", "classic")).toBe("system");
		expect(modeOf("light", "classic")).toBe("light");
		expect(depthFromAccount(4)).toBe("classic");
		expect(modeFromAccount("nope")).toBeNull();
	});

	test("Navy is the dark theme on the navy depth, account 5", () => {
		expect(modeOf("dark", "navy")).toBe("navy");
		expect(modeOf("system", "navy")).toBe("system");
		expect(depthFromAccount(5)).toBe("navy");
		expect(settle("navy")).toEqual({ dark: 5, depth: "navy", theme: "dark" });
		const look = { ...DEFAULT_LOOK, depth: "navy" as const };
		expect(parseLook(serializeLook(look)).depth).toBe("navy");
		expect(lookAttributes(look)["data-depth"]).toBe("navy");
	});

	test("Lights out stays the full-black page", () => {
		expect(modeOf("dark", "black")).toBe("lightsout");
		expect(
			lookAttributes({ ...DEFAULT_LOOK, depth: "black" })["data-depth"]
		).toBeUndefined();
	});

	test("the classic depth survives the look cookie", () => {
		const look = { ...DEFAULT_LOOK, depth: "classic" as const };
		expect(parseLook(serializeLook(look)).depth).toBe("classic");
		expect(lookAttributes(look)["data-depth"]).toBe("classic");
		expect(parseLook("depth=nope").depth).toBe("black");
	});

	test("every picker lands on the mode's own depth", () => {
		expect(settle("dark")).toEqual({ dark: 1, depth: "dim", theme: "dark" });
		expect(settle("lightsout")).toEqual({
			dark: 3,
			depth: "black",
			theme: "dark",
		});
		expect(settle("classic")).toEqual({
			dark: 4,
			depth: "classic",
			theme: "dark",
		});
		expect(settle("system")).toEqual({
			dark: 0,
			depth: "black",
			theme: "system",
		});
	});
});
