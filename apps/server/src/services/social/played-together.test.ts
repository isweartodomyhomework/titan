// "Played together" (#1056): games on the same server at the same time
// become contacts, and a dated reason shows how long ago ("2h ago").
import { describe, expect, test } from "bun:test";

import { scoreContacts } from "./contacts";
import {
	MIN_TOGETHER_MS,
	overlapOf,
	PLAYED_TOGETHER_WEIGHT,
	togetherInteractions,
} from "./played-together";
import { agoText, signalOf } from "./player-suggestions";

const NOW = new Date("2026-12-22T12:00:00Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const server = (id: string) => ({ toString: () => id });

describe("overlapOf", () => {
	test("the shared stretch on one server, nothing across servers", () => {
		const mine = {
			endedAt: ago(HOUR),
			serverId: server("hk"),
			startedAt: ago(3 * HOUR),
		};
		const theirs = {
			endedAt: ago(30 * MIN),
			serverId: server("hk"),
			startedAt: ago(2 * HOUR),
		};
		expect(overlapOf(mine, theirs)).toEqual({ end: ago(HOUR), ms: HOUR });
		expect(overlapOf(mine, { ...theirs, serverId: server("eu") })).toBeNull();
		// After the viewer left: no overlap.
		const late = { ...theirs, startedAt: ago(50 * MIN) };
		expect(overlapOf(mine, late)).toBeNull();
	});

	test("a session still open ends at its last heartbeat", () => {
		const open = {
			endedAt: null,
			lastSeenAt: ago(MIN),
			serverId: server("hk"),
			startedAt: ago(HOUR),
		};
		const mine = {
			endedAt: null,
			lastSeenAt: NOW,
			serverId: server("hk"),
			startedAt: ago(20 * MIN),
		};
		expect(overlapOf(mine, open)?.ms).toBe(19 * MIN);
	});
});

describe("togetherInteractions", () => {
	const mine = [
		{
			endedAt: ago(2 * HOUR),
			serverId: server("hk"),
			startedAt: ago(4 * HOUR),
		},
	];

	test("one per shared game, never self, never a short pass", () => {
		const others = [
			{
				endedAt: ago(HOUR),
				serverId: server("hk"),
				startedAt: ago(3 * HOUR),
				userId: server("mate"),
			},
			{
				endedAt: ago(2 * HOUR - MIN),
				serverId: server("hk"),
				startedAt: ago(2 * HOUR + MIN),
				userId: server("passer"),
			},
			{
				endedAt: ago(2 * HOUR),
				serverId: server("hk"),
				startedAt: ago(4 * HOUR),
				userId: server("me"),
			},
		];
		const out = togetherInteractions(mine, others, "me");
		expect(out.map((i) => i.userId)).toEqual(["mate"]);
		expect(out[0]?.at).toEqual(ago(2 * HOUR));
		expect(out[0]?.dated).toBe(true);
		expect(out[0]?.reason).toBe("Played together");
		// An hour together weighs 1.5 times a short game.
		expect(out[0]?.weight).toBeCloseTo(PLAYED_TOGETHER_WEIGHT * 1.5, 5);
		expect(MIN_TOGETHER_MS).toBeGreaterThan(2 * MIN);
	});

	test("the row reads 'Played together 2h ago'", () => {
		const others = [
			{
				endedAt: ago(HOUR),
				serverId: server("hk"),
				startedAt: ago(3 * HOUR),
				userId: server("mate"),
			},
		];
		const [contact] = scoreContacts(
			togetherInteractions(mine, others, "me"),
			NOW,
			"me"
		);
		expect(signalOf(contact, false, NOW).reason).toBe(
			"Played together 2h ago"
		);
		// Standing ties carry no time.
		expect(
			signalOf(
				{ at: null, reason: "Friends", score: 30, userId: "f" },
				false,
				NOW
			).reason
		).toBe("Friends");
	});
});

describe("agoText", () => {
	test("minutes, hours, days, weeks", () => {
		expect(agoText(ago(10_000), NOW)).toBe("just now");
		expect(agoText(ago(5 * MIN), NOW)).toBe("5m ago");
		expect(agoText(ago(2 * HOUR), NOW)).toBe("2h ago");
		expect(agoText(ago(3 * 24 * HOUR), NOW)).toBe("3d ago");
		expect(agoText(ago(21 * 24 * HOUR), NOW)).toBe("3w ago");
	});
});
