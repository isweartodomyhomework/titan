import { describe, expect, it } from "bun:test";

import { LawFilterSchema } from "./filter-schema";
import { giantFilterByFlag, isGiantNameRules } from "./giant";
import { readLegacyLaw } from "./legacy-parser";

const contains = (value: string, caseSensitive = false) => ({
	caseSensitive,
	match: "contains" as const,
	value,
});

// titantf/titan#812: giant robots are found by TF2's miniboss flag / size
// (`target.giant`), not by "Giant" / "Super" / … in the robot's name.
describe("giant robots by flag", () => {
	it("reads the legacy giant-name rules as `giant: true`", () => {
		const read = readLegacyLaw(
			"alive,robot!ENEMY,name;*Giant,name;*Super,name;*Major,name;*Colonel,name;*Titan"
		);
		expect(read.ok).toBe(true);
		expect(read.filter.target).toMatchObject({ giant: true, kind: "robot" });
		expect(read.filter.target?.names).toBeUndefined();
		expect(read.filter.target?.name).toBeUndefined();
	});

	it("reads one giant word, any case marker, the same way", () => {
		const read = readLegacyLaw("medic!ENEMY,name;#*Giant");
		expect(read.filter.target).toMatchObject({
			classes: ["medic"],
			giant: true,
		});
		expect(read.filter.target?.name).toBeUndefined();
	});

	it("keeps real name rules (a boss's exact name, other words)", () => {
		const exact = readLegacyLaw("robot!ENEMY,name;Giant Soldier Boss");
		expect(exact.filter.target?.giant).toBeUndefined();
		expect(exact.filter.target?.name).toMatchObject({
			match: "exact",
			value: "Giant Soldier Boss",
		});
		const mixed = readLegacyLaw("robot!ENEMY,name;*Giant,name;*Sir Nukesalot");
		expect(mixed.filter.target?.giant).toBeUndefined();
		expect(mixed.filter.target?.names).toHaveLength(2);
	});

	it("knows the giant words only as `contains` rules", () => {
		expect(
			isGiantNameRules([contains("Titan"), contains("colonel", true)])
		).toBe(true);
		expect(isGiantNameRules([])).toBe(false);
		expect(
			isGiantNameRules([
				{ caseSensitive: false, match: "exact", value: "Giant" },
			])
		).toBe(false);
	});

	it("rewrites a stored name-based filter and keeps the rest", () => {
		const stored = LawFilterSchema.parse({
			gamemodes: { any: ["*attack on teufort"] },
			target: {
				kind: "robot",
				names: ["Giant", "Super", "Major", "Colonel", "Titan"].map((n) =>
					contains(n)
				),
			},
			v: 1,
		});
		const out = giantFilterByFlag(stored);
		expect(LawFilterSchema.safeParse(out).success).toBe(true);
		expect(out.gamemodes).toEqual(stored.gamemodes);
		expect(out.target).toEqual({
			giant: true,
			kind: "robot",
			sameTeam: false,
			self: false,
		});
		const plain = LawFilterSchema.parse({ target: { kind: "robot" }, v: 1 });
		expect(giantFilterByFlag(plain)).toBe(plain);
	});
});
