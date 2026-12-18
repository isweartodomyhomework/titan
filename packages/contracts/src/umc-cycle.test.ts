import { describe, expect, test } from "bun:test";

import { parseRotation } from "./staff-map-pools";
import { looksLikeUmc, umcGroups } from "./umc-cycle";

const FILE = `// Multi-Mod
"umc_mapcycle"
{
	"Adventure Classics" // the old ones
	{
		"maps_invote"	"1"
		"cp_dustbowl"	{}
		"pl_badwater"
		{
			"display"	"Badwater {night}"
		}
	}
	"Payload"
	{
		"pl_badwater"	{}
		"pl_upward"	{}
		"pl_upward"	{}
	}
}
`;

describe("umc_mapcycle.txt", () => {
	test("groups and maps in file order; options are not maps", () => {
		expect(looksLikeUmc(FILE)).toBe(true);
		expect(looksLikeUmc("cp_dustbowl\npl_upward")).toBe(false);
		expect(umcGroups(FILE).slice(0, 2)).toEqual([
			{ group: "Adventure Classics", maps: ["cp_dustbowl", "pl_badwater"] },
			{ group: "Payload", maps: ["pl_badwater", "pl_upward", "pl_upward"] },
		]);
	});

	test("the outer block is optional", () => {
		expect(umcGroups('"Arena" { "arena_well" {} }')).toEqual([
			{ group: "Arena", maps: ["arena_well"] },
		]);
	});

	test("a map is once per group; the same map in two groups stays", () => {
		const parsed = parseRotation(FILE);
		expect(parsed.entries).toEqual([
			{ group: "Adventure Classics", map: "cp_dustbowl" },
			{ group: "Adventure Classics", map: "pl_badwater" },
			{ group: "Payload", map: "pl_badwater" },
			{ group: "Payload", map: "pl_upward" },
		]);
		expect(parsed.maps).toEqual(["cp_dustbowl", "pl_badwater", "pl_upward"]);
		expect(parsed.repeated).toBe(1);
		expect(parsed.groups).toBe(2);
		expect(parsed.invalid).toEqual([]);
	});

	test("a group a server cannot write back is left out", () => {
		const parsed = parseRotation('"A\\B" { "cp_x" {} } "C" { "../x" {} }');
		expect(parsed.invalid).toEqual(["A\\B", "../x"]);
		expect(parsed.entries).toEqual([]);
	});
});
