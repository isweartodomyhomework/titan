import { describe, expect, test } from "bun:test";

import { climbedFrom } from "./level-memory";

const now = { level: 5, player: "a", season: 2 };
const saved = (over: object) => JSON.stringify({ ...now, ...over });

describe("climbedFrom", () => {
	test("gives the old level after a climb", () => {
		expect(climbedFrom(saved({ level: 3 }), now)).toBe(3);
	});

	test("the first sighting is not a climb", () => {
		expect(climbedFrom(null, now)).toBeNull();
	});

	test("the same or a lower level is not a climb", () => {
		expect(climbedFrom(saved({}), now)).toBeNull();
		expect(climbedFrom(saved({ level: 9 }), now)).toBeNull();
	});

	test("another season or another player starts fresh", () => {
		expect(climbedFrom(saved({ level: 3, season: 1 }), now)).toBeNull();
		expect(climbedFrom(saved({ level: 3, player: "b" }), now)).toBeNull();
	});

	test("a broken saved value is ignored", () => {
		expect(climbedFrom("{", now)).toBeNull();
		expect(climbedFrom("null", now)).toBeNull();
		expect(climbedFrom("5", now)).toBeNull();
	});
});
