// The rotation the game plugin reads for its chat (#871): target, defeated
// mark, the next turn and today's seven turns, in unix seconds.
//
// Run: bun test src/services/legends/game-target.test.ts
import { describe, expect, test } from "bun:test";

import { gameTarget } from "./game-target";

const ENDS = new Date("2027-01-01T00:00:00.000Z");
/** 19 Dec 2026 runs I to VII: at 09:50 UTC it is III's turn. */
const NOW = new Date("2026-12-19T09:50:00.000Z");
const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

const bosses = [1, 2, 3, 4, 5, 6, 7].map((slot) => ({
	beatenAt: slot === 3 ? new Date("2026-12-18T00:00:00.000Z") : null,
	name: `Legend ${slot}`,
	slot,
}));

describe("gameTarget", () => {
	test("the running turn, its mark, the next turn and today", () => {
		const target = gameTarget(bosses, ENDS, NOW);
		expect(target?.slot).toBe(3);
		expect(target?.numeral).toBe("III");
		expect(target?.name).toBe("Legend 3");
		expect(target?.defeated).toBe(true);
		expect(target?.endsAt).toBe(unix("2026-12-19T10:17:08.571Z"));
		expect(target?.next).toEqual({
			name: "Legend 4",
			numeral: "IV",
			slot: 4,
		});
		expect(target?.today.map((t) => t.slot)).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(target?.today[0]?.startsAt).toBe(unix("2026-12-19T00:00:00Z"));
	});

	test("the next day runs backwards; nothing after the hunt", () => {
		const target = gameTarget(bosses, ENDS, new Date("2026-12-20T00:10:00Z"));
		expect(target?.slot).toBe(7);
		expect(target?.defeated).toBe(false);
		expect(target?.today.map((t) => t.slot)).toEqual([7, 6, 5, 4, 3, 2, 1]);
		expect(gameTarget(bosses, ENDS, ENDS)).toBeNull();
	});
});
