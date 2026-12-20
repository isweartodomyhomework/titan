import { describe, expect, test } from "bun:test";
import { paintForTeam } from "@hype/tf-stage";

import { readLoadout, writeLoadout } from "./loadout-link";
import { canColor, PAINTS, paintCan, teamPaint } from "./paints";

describe("paints", () => {
	test("every can has its own colour, and the seven team paints a BLU side", () => {
		const colors = PAINTS.flatMap((can) =>
			can.blu === undefined ? [can.color] : [can.color, can.blu]
		);
		expect(new Set(colors).size).toBe(colors.length);
		expect(PAINTS.filter((can) => can.blu !== undefined)).toHaveLength(7);
		expect(PAINTS).toHaveLength(29);
	});

	test("the icon and the 3D merc agree on every can and team", () => {
		for (const can of PAINTS) {
			for (const team of ["red", "blu"] as const) {
				expect(teamPaint(can.color, team)).toBe(paintForTeam(can.color, team));
			}
		}
	});

	test("a team paint shows RED on RED and BLU on BLU; a plain paint on both", () => {
		expect(teamPaint(0xb8_38_3b, "red")).toBe(0xb8_38_3b);
		expect(teamPaint(0xb8_38_3b, "blu")).toBe(0x58_85_a2);
		expect(teamPaint(0x58_85_a2, "red")).toBe(0xb8_38_3b);
		expect(teamPaint(0x32_cd_32, "blu")).toBe(0x32_cd_32);
	});

	test("a can is found by either side, and kept by its RED colour", () => {
		expect(paintCan(0x28_39_4d)?.name).toBe("An Air of Debonair");
		expect(canColor(0x28_39_4d)).toBe(0x65_47_40);
		expect(canColor(0x12_34_56)).toBe(0x12_34_56);
	});
});

describe("loadout link: team", () => {
	test("BLU rides in the link and comes back; RED is left out", () => {
		const blu = readLoadout("c=soldier&cosmetic1=378-pb8383b&team=blu");
		expect(blu?.team).toBe("blu");
		expect(blu?.kit?.cosmetic1).toEqual({ defindex: 378, paint: 0xb8_38_3b });
		expect(blu && writeLoadout(blu)).toContain("team=blu");

		const red = readLoadout("c=soldier&team=red");
		expect(red && "team" in red).toBe(false);
		expect(red && writeLoadout(red)).not.toContain("team");
	});

	test("a team paint linked by its BLU colour is kept by its RED one", () => {
		const loadout = readLoadout("c=soldier&cosmetic1=378-p5885a2");
		expect(loadout?.kit?.cosmetic1?.paint).toBe(0xb8_38_3b);
	});
});
