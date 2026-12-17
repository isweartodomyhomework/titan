import { describe, expect, test } from "bun:test";

import { keepOnPc } from "./account-settings";
import { themeOf } from "./theme";

describe("account settings", () => {
	test("themes only the website has are drawn as dark", () => {
		expect(
			["light", "system", "dark", "lightsout", "navy", "classic"].map(themeOf)
		).toEqual(["light", "system", "dark", "dark", "dark", "dark"]);
	});

	test("a setting is kept on this PC once and given back", () => {
		expect(keepOnPc(undefined, "launchOptions", true)).toEqual([
			"launchOptions",
		]);
		expect(
			keepOnPc(["launchOptions", "autoUpdateContent"], "launchOptions", true)
		).toEqual(["autoUpdateContent", "launchOptions"]);
		expect(
			keepOnPc(
				["launchOptions", "autoUpdateContent"],
				"autoUpdateContent",
				false
			)
		).toEqual(["launchOptions"]);
	});
});
