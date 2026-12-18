// Secret Santa: the schedule and the cycle. Matching is in
// secret-santa-matching.test.ts, gifts in secret-santa-gifts.test.ts, delivery
// and cancel in secret-santa-delivery.test.ts, HTTP in
// routes/secret-santa*.routes.test.ts.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	defaultSantaSchedule,
	nextSantaOpening,
	SANTA_SCHEDULE_KEYS,
	santaStageAt,
} from "@hype/contracts/secret-santa";

import { SANTA_MIN_ITEM_VALUE_CENTS } from "./common";
import { buildCycle, cyclePairs } from "./matching";
import { planScheduleEdit, stageOf } from "./schedule";
import { codeOf, dec, makeEvent, setupSantaDb, wipe } from "./test-helpers";

setupSantaDb();
beforeEach(wipe);

describe("schedule", () => {
	test("default 2026 schedule: joining from 1 Dec to 24 Dec 23:00 UTC, gifts open on Christmas Day", () => {
		const s = defaultSantaSchedule(2026);
		expect(s.signupOpensAt).toBe("2026-12-01T00:00:00.000Z");
		expect(s.signupClosesAt).toBe("2026-12-24T23:00:00.000Z");
		expect(s.opensAt).toBe("2026-12-25T00:00:00.000Z");
		expect(s.deliverAt).toBe("2027-01-24T00:00:00.000Z");
		const times = SANTA_SCHEDULE_KEYS.map((k) => Date.parse(s[k]));
		expect([...times].sort((a, b) => a - b)).toEqual(times);
	});

	test("a boundary belongs to the stage that starts at it", () => {
		const s = defaultSantaSchedule(2026);
		const at = (iso: string, shift = 0) =>
			santaStageAt(s, Date.parse(iso) + shift);
		expect(at(s.signupOpensAt, -1)).toBe("upcoming");
		expect(at(s.signupOpensAt)).toBe("join");
		expect(at(s.signupClosesAt, -1)).toBe("join");
		expect(at(s.signupClosesAt)).toBe("waiting");
		expect(at(s.opensAt, -1)).toBe("waiting");
		expect(at(s.opensAt)).toBe("open");
		expect(at(s.deliverAt, -1)).toBe("open");
		expect(at(s.deliverAt)).toBe("done");
	});

	test("the next opening of joining: this year's before 1 Dec, then next year's", () => {
		expect(nextSantaOpening(Date.UTC(2026, 5, 1))).toBe(
			"2026-12-01T00:00:00.000Z"
		);
		expect(nextSantaOpening(dec(1).getTime())).toBe("2027-12-01T00:00:00.000Z");
	});

	test("the default minimum is derived from the exchange rate: 900 gems at 30 cents", () => {
		expect(SANTA_MIN_ITEM_VALUE_CENTS).toBe(27_000);
	});

	test("staff edits: a passed time is fixed, a new time must be ahead and in order", async () => {
		const event = await makeEvent();
		const now = dec(11, 12);
		const plan = (patch: Parameters<typeof planScheduleEdit>[1]) => () =>
			Promise.resolve(planScheduleEdit(event, patch, now));
		// Joining opened on 1 Dec: that time has passed.
		expect(await codeOf(plan({ signupOpensAt: dec(14) }))).toBe(
			"STAGE_STARTED"
		);
		// Joining is open; its end is ahead and can move, but not into the past.
		expect(await codeOf(plan({ signupClosesAt: dec(11, 6) }))).toBe(
			"STAGE_IN_PAST"
		);
		// Order: gifts cannot open before joining closes.
		expect(await codeOf(plan({ opensAt: dec(20) }))).toBe("SCHEDULE_ORDER");
		// At least one hour between two stages.
		expect(await codeOf(plan({ signupClosesAt: dec(24, 23, 30) }))).toBe(
			"SCHEDULE_ORDER"
		);
		const ok = planScheduleEdit(event, { signupClosesAt: dec(23) }, now);
		expect(ok.changes.map((c) => c.key)).toEqual(["signupClosesAt"]);
		expect(ok.next.signupClosesAt.toISOString()).toBe(
			"2026-12-23T00:00:00.000Z"
		);
		expect(stageOf({ ...event, ...ok.next }, dec(23, 12))).toBe("waiting");
	});
});

describe("cycle", () => {
	const ids = (n: number) =>
		Array.from({ length: n }, (_, i) => `u${String(i).padStart(3, "0")}`);

	test("one single cycle: nobody draws themselves, everyone gives and receives once", () => {
		for (let n = 2; n <= 40; n += 1) {
			const order = buildCycle(ids(n), `seed-${n}`, 2026);
			expect([...order].sort()).toEqual(ids(n));
			const pairs = cyclePairs(order);
			const next = new Map(pairs.map((p) => [p.santa, p.recipient]));
			expect(pairs.every((p) => p.santa !== p.recipient)).toBe(true);
			expect(new Set(pairs.map((p) => p.recipient)).size).toBe(n);
			// Following the links from one player visits all of them before returning.
			let at = order[0] as string;
			const seen = new Set<string>();
			while (!seen.has(at)) {
				seen.add(at);
				at = next.get(at) as string;
			}
			expect(seen.size).toBe(n);
		}
		expect(cyclePairs(["solo"])).toEqual([]);
	});

	test("the seed decides the draw: same seed same cycle, input order does not matter", () => {
		const a = buildCycle(ids(12), "seed-a", 2026);
		expect(buildCycle([...ids(12)].reverse(), "seed-a", 2026)).toEqual(a);
		expect(buildCycle(ids(12), "seed-b", 2026)).not.toEqual(a);
	});
});
