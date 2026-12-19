/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type {
	CommunityOverview,
	CommunityWeek,
} from "@hype/contracts/challenges";
import type { RaidsResponse } from "@hype/contracts/events";
import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";

import {
	liveNowCards,
	liveNowCount,
	liveNowGrid,
	raidEndsAt,
	timeLeft,
} from "./live-now-model";

const legend = (slot: number, status: Legend["status"]): Legend =>
	({
		art: null,
		className: "medic",
		health: 1000,
		maxHealth: 5000,
		name: `Legend ${slot}`,
		numeral: "I",
		slot,
		status,
	}) as Legend;

const hunt = (...legends: Legend[]): LegendsHunt =>
	({
		allBeaten: false,
		endsAt: "",
		legends,
		open: true,
		season: 1,
	}) as LegendsHunt;

const raids = (current: RaidsResponse["current"]): RaidsResponse => ({
	current,
	history: [],
	pool: [],
});

const week = (status: CommunityWeek["status"]): CommunityOverview => ({
	current: {
		challengeName: "Damage Tanks",
		completedAt: null,
		expiresAt: "2026-12-23T00:00:00.000Z",
		goal: 100,
		id: "w",
		participants: 3,
		percent: 20,
		progress: 20,
		startedAt: "2026-12-16T00:00:01.220Z",
		status,
		topContributors: [],
		week: 1,
	},
	recent: [],
});

const RAID = {
	day: "2026-12-19",
	gamemode: "x1000",
	id: "r",
	startedAt: "2026-12-19T00:01:00.085Z",
};

describe("live now hide rules", () => {
	test("all three live: the awake legend, today's raid, the active week", () => {
		const cards = liveNowCards({
			community: week("active"),
			hunt: hunt(legend(1, "beaten"), legend(2, "awake"), legend(3, "asleep")),
			raids: raids(RAID),
		});
		expect(cards.legend?.slot).toBe(2);
		expect(cards.raid?.gamemode).toBe("x1000");
		expect(cards.goal?.challengeName).toBe("Damage Tanks");
		expect(liveNowCount(cards)).toBe(3);
	});

	test("no awake legend hides the legend card", () => {
		const cards = liveNowCards({
			community: null,
			hunt: hunt(legend(1, "beaten"), legend(2, "asleep")),
			raids: null,
		});
		expect(cards.legend).toBeNull();
	});

	test("no current raid hides the raid card", () => {
		const cards = liveNowCards({
			community: null,
			hunt: null,
			raids: raids(null),
		});
		expect(cards.raid).toBeNull();
	});

	test("a completed week or none hides the goal card", () => {
		expect(
			liveNowCards({ community: week("completed"), hunt: null, raids: null })
				.goal
		).toBeNull();
		expect(
			liveNowCards({
				community: { current: null, recent: [] },
				hunt: null,
				raids: null,
			}).goal
		).toBeNull();
	});

	test("nothing live: no cards, so no row", () => {
		expect(
			liveNowCount(liveNowCards({ community: null, hunt: null, raids: null }))
		).toBe(0);
	});
});

describe("live now grid", () => {
	test("three cards: the legend leads wider, spans the tablet row", () => {
		const { grid, legendSpan } = liveNowGrid(3);
		expect(grid).toContain("lg:grid-cols-[1.4fr_1fr_1fr]");
		expect(legendSpan).toContain("sm:col-span-2");
	});

	test("two share the width, one takes it all", () => {
		expect(liveNowGrid(2).grid).toContain("sm:grid-cols-2");
		expect(liveNowGrid(2).legendSpan).toBe("");
		expect(liveNowGrid(1).grid).toBe("grid gap-3");
	});
});

describe("live now times", () => {
	test("a raid ends when the next one starts, 00:01 UTC the next day", () => {
		expect(new Date(raidEndsAt(RAID)).toISOString()).toBe(
			"2026-12-20T00:01:00.000Z"
		);
		expect(
			new Date(
				raidEndsAt({ day: "", startedAt: "2026-12-18T00:01:00.000Z" })
			).toISOString()
		).toBe("2026-12-19T00:01:00.000Z");
	});

	test("time left in plain words, nothing once it has passed", () => {
		const min = 60_000;
		expect(timeLeft((3 * 1440 + 14 * 60) * min)).toBe("3 d 14 h");
		expect(timeLeft((14 * 60 + 39) * min)).toBe("14 h 39 min");
		expect(timeLeft(2 * 60 * min)).toBe("2 h");
		expect(timeLeft(5 * min - 1)).toBe("5 min");
		expect(timeLeft(0)).toBeNull();
		expect(timeLeft(Number.NaN)).toBeNull();
	});
});
