import { describe, expect, test } from "bun:test";

import {
	careerRank,
	careerRankName,
} from "@/components/progression/level-badge-model";
import { chipRank } from "@/components/progression/player-levels";

/** Text that means a value was printed raw. */
const RAW = /undefined|NaN|\[object/;

describe("chipRank (#808)", () => {
	test("the career chip names its rank", () => {
		for (const level of [1, 151, 812, 1201, 3650]) {
			expect(chipRank({ kind: "career", level })).toBe(
				careerRankName(careerRank(level))
			);
		}
		expect(chipRank({ kind: "career", level: 812 })).toBe("Mercenary VI");
	});

	test("the season chip shows its place, and nothing when unranked", () => {
		expect(
			chipRank({ kind: "season", level: 4, place: 1234, season: 12 })
		).toBe("#1,234");
		expect(chipRank({ kind: "season", level: 4 })).toBeNull();
	});

	test("other levels carry no rank, and no rank reads as a raw value", () => {
		expect(chipRank({ kind: "pass", level: 9 })).toBeNull();
		for (const level of [0, Number.NaN, 25]) {
			const rank = chipRank({ kind: "career", level }) ?? "";
			expect(rank).not.toMatch(RAW);
		}
	});
});
