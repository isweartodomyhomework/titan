import { describe, expect, test } from "bun:test";

import { paintForTeam } from "../src/team";

describe("paintForTeam", () => {
	test("a team paint leaves its BLU side on BLU and its RED side on RED", () => {
		// Team Spirit and An Air of Debonair, by the RED colour an item keeps.
		expect(paintForTeam(0xb8_38_3b, "blu")).toBe(0x58_85_a2);
		expect(paintForTeam(0xb8_38_3b, "red")).toBe(0xb8_38_3b);
		expect(paintForTeam(0x65_47_40, "blu")).toBe(0x28_39_4d);
		expect(paintForTeam(0x65_47_40, "red")).toBe(0x65_47_40);
	});

	test("a plain paint is the same on both teams", () => {
		expect(paintForTeam(0x32_cd_32, "red")).toBe(0x32_cd_32);
		expect(paintForTeam(0x32_cd_32, "blu")).toBe(0x32_cd_32);
	});

	test("a BLU colour already resolved stays as it is", () => {
		expect(paintForTeam(0x58_85_a2, "blu")).toBe(0x58_85_a2);
	});
});
