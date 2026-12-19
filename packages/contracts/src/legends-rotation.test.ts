import { describe, expect, test } from "bun:test";

import { LEGEND_COUNT } from "./legends-hunt";
import {
	ROTATION_DAY_MS,
	ROTATION_TURNS,
	rotationDay,
	rotationNextTurn,
	rotationReversed,
	rotationSchedule,
	rotationTurnAt,
} from "./legends-rotation";

const utc = (iso: string) => new Date(`${iso}Z`);
/** 24/7 hours, about 3 h 25 min 42.857 s. */
const TURN_MS = ROTATION_DAY_MS / 7;

describe("global boss rotation (#871)", () => {
	test("one turn per legend", () => {
		expect(ROTATION_TURNS).toBe(LEGEND_COUNT);
	});

	test("a day starts at 00:00 UTC with its first turn", () => {
		const at = utc("2026-12-20T00:00:00.000");
		const turn = rotationTurnAt(at);
		expect(turn.turn).toBe(0);
		expect(turn.startsAt.getTime()).toBe(at.getTime());
		expect(turn.day).toBe(rotationDay(at));
		// The last millisecond of the day before is that day's last turn.
		const before = rotationTurnAt(new Date(at.getTime() - 1));
		expect(before.turn).toBe(6);
		expect(before.endsAt.getTime()).toBe(at.getTime());
	});

	test("turns last 24/7 hours and tile the day with no gap", () => {
		const schedule = rotationSchedule(utc("2026-12-19T13:00:00"));
		expect(schedule).toHaveLength(7);
		expect(schedule[0]?.startsAt.toISOString()).toBe(
			"2026-12-19T00:00:00.000Z"
		);
		expect(schedule[6]?.endsAt.toISOString()).toBe("2026-12-20T00:00:00.000Z");
		for (let i = 0; i < schedule.length; i += 1) {
			const turn = schedule[i];
			if (!turn) {
				throw new Error("missing turn");
			}
			const length = turn.endsAt.getTime() - turn.startsAt.getTime();
			expect(Math.abs(length - TURN_MS)).toBeLessThanOrEqual(1);
			if (i > 0) {
				expect(turn.startsAt.getTime()).toBe(
					schedule[i - 1]?.endsAt.getTime() ?? Number.NaN
				);
			}
		}
		// The first change is at 03:25:42.857 UTC.
		expect(schedule[1]?.startsAt.toISOString()).toBe(
			"2026-12-19T03:25:42.857Z"
		);
	});

	test("every legend gets a turn every day", () => {
		for (const iso of ["2026-12-19T05:00:00", "2026-12-20T05:00:00"]) {
			const slots = rotationSchedule(utc(iso)).map((t) => t.slot);
			expect([...slots].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
		}
	});

	test("the order runs I to VII one day and VII to I the next", () => {
		const a = rotationSchedule(utc("2026-12-19T12:00:00"));
		const b = rotationSchedule(utc("2026-12-20T12:00:00"));
		const forward = [1, 2, 3, 4, 5, 6, 7];
		const backward = [7, 6, 5, 4, 3, 2, 1];
		const orders = [a.map((t) => t.slot), b.map((t) => t.slot)];
		expect(orders).toContainEqual(forward);
		expect(orders).toContainEqual(backward);
		expect(a[0]?.reversed).not.toBe(b[0]?.reversed);
		// Even UTC days run forward.
		expect(rotationReversed(0)).toBe(false);
		expect(rotationReversed(1)).toBe(true);
		expect(rotationReversed(-1)).toBe(true);
	});

	test("a legend's turn moves to other hours on the next day", () => {
		const a = rotationSchedule(utc("2026-12-19T12:00:00"));
		const b = rotationSchedule(utc("2026-12-20T12:00:00"));
		// IV sits in the middle of both orders, so only its hours stay put.
		for (const slot of [1, 2, 3, 5, 6, 7]) {
			const hourA = a.find((t) => t.slot === slot)?.startsAt.getUTCHours();
			const hourB = b.find((t) => t.slot === slot)?.startsAt.getUTCHours();
			expect(hourA).not.toBe(hourB);
		}
	});

	test("the target at a moment is the turn of the schedule that holds it", () => {
		const day = utc("2026-12-21T00:00:00").getTime();
		for (let ms = day; ms < day + ROTATION_DAY_MS; ms += 997_331) {
			const at = new Date(ms);
			const turn = rotationTurnAt(at);
			expect(turn.startsAt.getTime()).toBeLessThanOrEqual(ms);
			expect(turn.endsAt.getTime()).toBeGreaterThan(ms);
			expect(rotationSchedule(at)[turn.turn]).toEqual(turn);
		}
	});

	test("boundaries are exact to the millisecond", () => {
		for (const turn of rotationSchedule(utc("2026-12-22T09:00:00"))) {
			expect(rotationTurnAt(turn.startsAt)).toEqual(turn);
			expect(rotationTurnAt(new Date(turn.endsAt.getTime() - 1))).toEqual(turn);
		}
	});

	test("the next turn follows on, across midnight too", () => {
		const first = rotationTurnAt(utc("2026-12-19T01:00:00"));
		const second = rotationNextTurn(first);
		expect(second.turn).toBe(1);
		expect(second.startsAt.getTime()).toBe(first.endsAt.getTime());
		const last = rotationTurnAt(utc("2026-12-19T23:00:00"));
		const morning = rotationNextTurn(last);
		expect(morning.day).toBe(last.day + 1);
		expect(morning.turn).toBe(0);
		expect(morning.startsAt.getTime()).toBe(last.endsAt.getTime());
		// The day that ran forward ends on VII, and the reversed one starts there.
		expect(morning.slot).toBe(last.slot);
	});

	test("the same moment gives the same target everywhere", () => {
		const at = utc("2026-12-24T17:43:12.345");
		expect(rotationTurnAt(new Date(at.getTime()))).toEqual(rotationTurnAt(at));
	});
});
