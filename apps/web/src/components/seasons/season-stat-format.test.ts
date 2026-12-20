import { describe, expect, test } from "bun:test";

import {
	formatHours,
	seasonEmptyLine,
	seasonMetricLabel,
	seasonStatPhrase,
	seasonValueLabel,
	seasonValueText,
} from "./season-stat-format";

describe("season board values", () => {
	test("time played is hours with one decimal, cut toward zero", () => {
		expect(formatHours(0)).toBe("0.0");
		expect(formatHours(45_000)).toBe("12.5");
		expect(formatHours(3599)).toBe("0.9");
		expect(formatHours(3600 * 1234)).toBe("1,234.0");
		expect(seasonValueText("timePlayed", 5400)).toBe("1.5");
	});

	test("counts read like the other boards", () => {
		expect(seasonValueText("kills", 1204)).toBe("1,204");
		expect(seasonValueText("damage", 123_456)).toBe("123.4K");
		expect(seasonValueText("xp", 9999)).toBe("9,999");
	});

	test("values carry their unit, singular for one", () => {
		expect(seasonValueLabel("xp", 4500)).toBe("4,500 XP");
		expect(seasonValueLabel("kills", 1204)).toBe("1,204 kills");
		expect(seasonValueLabel("kills", 1)).toBe("1 kill");
		expect(seasonValueLabel("timePlayed", 3600)).toBe("1.0 hour");
		expect(seasonValueLabel("timePlayed", 45_000)).toBe("12.5 hours");
		expect(seasonValueLabel("healing", 1)).toBe("1 HP restored");
	});

	test("stat names in a sentence", () => {
		expect(seasonStatPhrase("damage")).toBe("damage dealt");
		expect(seasonStatPhrase("uberchargesDeployed")).toBe(
			"ÜberCharges deployed"
		);
		expect(seasonMetricLabel("xp")).toBe("season XP");
		expect(seasonMetricLabel("critKills")).toBe("critical kills");
		expect(seasonEmptyLine("kills")).toBe("No one has kills this season yet.");
		expect(seasonEmptyLine("xp")).toBe(
			"No season XP yet. Play on any server to get on the board."
		);
	});
});
