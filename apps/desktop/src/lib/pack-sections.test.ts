import { describe, expect, test } from "bun:test";

import { bulkLabel, groupPacks, packSection } from "./pack-sections";

describe("pack sections", () => {
	test("keys pick the section", () => {
		expect(packSection("core")).toBe("titan");
		expect(packSection("mode-mvm")).toBe("modes");
		expect(packSection("maps-cp")).toBe("maps");
		expect(packSection("maps")).toBe("maps");
		expect(packSection("mapsfoo")).toBe("titan");
	});

	test("groups keep section order and drop empty sections", () => {
		const groups = groupPacks([
			{ key: "maps-cp" },
			{ key: "core" },
			{ key: "maps-koth" },
		]);
		expect(groups.map((g) => g.id)).toEqual(["titan", "maps"]);
		expect(groups[1]?.packs.map((p) => p.key)).toEqual([
			"maps-cp",
			"maps-koth",
		]);
	});

	test("bulk button says Update all only when every pack is an update", () => {
		expect(bulkLabel([{ status: "outdated" }, { status: "outdated" }])).toBe(
			"Update all (2)"
		);
		expect(
			bulkLabel([{ status: "outdated" }, { status: "not_installed" }])
		).toBe("Install all (2)");
		expect(bulkLabel([])).toBe("Install all (0)");
	});
});
