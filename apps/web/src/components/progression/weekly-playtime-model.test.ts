/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { claimPresenceBeat } from "../core/presence-throttle";
import {
	ACTIVE_BEAT_GAP_MS,
	ACTIVE_BEAT_KEY,
	grantedToast,
	IDLE_AFTER_MS,
	isActiveNow,
	itemLine,
	tierProgress,
} from "./weekly-playtime-model";

const tier = (hours: number, claimed = false) => ({ claimed, hours });

describe("tierProgress", () => {
	test("shows hours toward the tier, rounded down to one decimal", () => {
		expect(tierProgress(tier(10), 4.27)).toEqual({
			percent: 43,
			text: "4.2 / 10 h",
		});
		expect(tierProgress(tier(25), 0)).toEqual({ percent: 0, text: "0 / 25 h" });
	});

	test("stops at the tier and never goes below zero", () => {
		expect(tierProgress(tier(10), 31)).toEqual({
			percent: 100,
			text: "10 / 10 h",
		});
		expect(tierProgress(tier(10), -2).percent).toBe(0);
	});

	test("a claimed tier is full even once the rolling week drops", () => {
		expect(tierProgress(tier(50, true), 12)).toEqual({
			percent: 100,
			text: "50 / 50 h",
		});
	});
});

describe("granted rewards", () => {
	const granted = (hours: number, label: string) => ({
		hours,
		items: [{ name: label, quality: "Epic", qty: 1 }],
		label,
		tier: `h${hours}`,
	});

	test("one tier names its hours", () => {
		expect(grantedToast([granted(10, "Epic Chest")])).toEqual({
			description: "Epic Chest",
			title: "Weekly playtime reward: 10 hours this week",
		});
	});

	test("several tiers at once are listed together", () => {
		expect(
			grantedToast([granted(10, "Epic Chest"), granted(25, "Legendary Chest")])
		).toEqual({
			description: "Epic Chest + Legendary Chest",
			title: "Weekly playtime rewards",
		});
	});

	test("item lines show a count above one", () => {
		expect(itemLine({ name: "Supply Drop Fragment", qty: 5 })).toBe(
			"5x Supply Drop Fragment"
		);
		expect(itemLine({ name: "Epic Chest", qty: 1 })).toBe("Epic Chest");
	});
});

describe("active-time beat", () => {
	test("only a visible tab used in the last 3 minutes counts", () => {
		const now = 1_000_000;
		expect(isActiveNow({ hidden: false, lastInputAt: now - 1000, now })).toBe(
			true
		);
		expect(isActiveNow({ hidden: true, lastInputAt: now, now })).toBe(false);
		expect(
			isActiveNow({ hidden: false, lastInputAt: now - IDLE_AFTER_MS, now })
		).toBe(false);
	});

	test("tabs of one browser share the beat", () => {
		const data = new Map<string, string>();
		const store = {
			getItem: (k: string) => data.get(k) ?? null,
			setItem: (k: string, v: string) => {
				data.set(k, v);
			},
		};
		const t = 5_000_000;
		expect(
			claimPresenceBeat(store, t, ACTIVE_BEAT_KEY, ACTIVE_BEAT_GAP_MS)
		).toBe(true);
		expect(
			claimPresenceBeat(store, t + 10_000, ACTIVE_BEAT_KEY, ACTIVE_BEAT_GAP_MS)
		).toBe(false);
		expect(
			claimPresenceBeat(
				store,
				t + ACTIVE_BEAT_GAP_MS,
				ACTIVE_BEAT_KEY,
				ACTIVE_BEAT_GAP_MS
			)
		).toBe(true);
	});
});
