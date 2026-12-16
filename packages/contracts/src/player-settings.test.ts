// The player settings list must stay consistent: every row can be shown,
// checked and stored without a special case per setting.
import { describe, expect, test } from "bun:test";

import {
	PLAYER_SETTING_DEFAULTS,
	PLAYER_SETTING_SECTIONS,
	PLAYER_SETTINGS,
	type PlayerSetting,
	playerSettingsFor,
} from "./player-settings";

const LIST: readonly PlayerSetting[] = PLAYER_SETTINGS;

const inLimits = (setting: PlayerSetting): boolean => {
	switch (setting.type) {
		case "integer":
			return (
				setting.default >= setting.min &&
				setting.default <= setting.max &&
				(setting.default - setting.min) % setting.step === 0 &&
				setting.min % setting.step === 0
			);
		case "choice":
			return setting.options.some(({ value }) => value === setting.default);
		case "text":
			return setting.default.length <= setting.maxLength;
		default:
			return true;
	}
};

describe("player settings list", () => {
	test("keys are unique and every default is inside its own limits", () => {
		const keys = LIST.map((setting) => setting.key);
		expect(new Set(keys).size).toBe(keys.length);
		expect(Object.keys(PLAYER_SETTING_DEFAULTS).sort()).toEqual(
			[...keys].sort()
		);
		expect(LIST.filter((setting) => !inLimits(setting))).toEqual([]);
	});

	test("every setting has a section, a label and a place that uses it", () => {
		const sections = new Set<string>(
			PLAYER_SETTING_SECTIONS.map((section) => section.id)
		);
		for (const setting of LIST) {
			expect([setting.key, sections.has(setting.section)]).toEqual([
				setting.key,
				true,
			]);
			expect(setting.label.length).toBeGreaterThan(0);
			expect(setting.usedBy.length).toBeGreaterThan(0);
		}
	});

	test("choice values are unique, and the default is open to everyone", () => {
		for (const setting of LIST) {
			if (setting.type !== "choice") {
				continue;
			}
			const values = setting.options.map((option) => option.value);
			expect(new Set(values).size).toBe(values.length);
			const start = setting.options.find(
				(option) => option.value === setting.default
			);
			expect(start?.access ?? "everyone").toBe("everyone");
		}
	});

	test("each surface gets only its own settings", () => {
		for (const surface of ["game", "launcher", "site"] as const) {
			const rows = playerSettingsFor(surface);
			expect(rows.length).toBeGreaterThan(0);
			expect(rows.every((row) => row.usedBy.includes(surface))).toBe(true);
		}
	});
});
