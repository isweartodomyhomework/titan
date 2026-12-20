import { describe, expect, test } from "bun:test";
import type {
	SeasonLeaderboardResponse,
	SeasonLeaderboardRow,
} from "@hype/contracts/progression";
import { seasonStatsOf } from "@hype/contracts/progression-season-stats";
import { seasonLeaders, standingLine } from "./season-rail-card";

const row = (rank: number): SeasonLeaderboardRow => ({
	country: null,
	level: 40 - rank,
	player: {
		avatar: `https://avatars.steamstatic.com/${rank}_full.jpg`,
		name: `Player ${rank}`,
		nameColor: "",
		steamId: `7656119800000000${rank}`,
	},
	rank,
	stats: seasonStatsOf(undefined),
	value: 10_000 - rank,
	xp: 10_000 - rank,
});

const board = (rows: number): SeasonLeaderboardResponse => ({
	country: null,
	frozen: false,
	items: Array.from({ length: rows }, (_, i) => row(i + 1)),
	season: {
		endsAt: "2027-01-01T00:00:00.000Z",
		frozenAt: null,
		name: "Season 1",
		number: 1,
		players: rows,
		rewardsPaidAt: null,
		startsAt: "2026-12-01T00:00:00.000Z",
		status: "active",
	},
	stat: "xp",
});

describe("seasonLeaders", () => {
	test("the first three of the top 100 lead the card", () => {
		expect(seasonLeaders(board(100)).map((r) => r.rank)).toEqual([1, 2, 3]);
	});

	test("a short board or no answer gives what there is", () => {
		expect(seasonLeaders(board(2))).toHaveLength(2);
		expect(seasonLeaders(null)).toEqual([]);
		expect(seasonLeaders(undefined)).toEqual([]);
	});
});

describe("standingLine", () => {
	const standing = {
		level: 7,
		xp: 12_345,
		xpForNextLevel: 2000,
		xpIntoLevel: 1500,
	};

	test("a running season counts down to the next level", () => {
		expect(standingLine(standing, false)).toBe("500 XP to level 8");
	});

	test("an ended season shows the XP earned in it", () => {
		expect(standingLine(standing, true)).toContain("XP this season");
	});

	test("never a negative count", () => {
		expect(standingLine({ ...standing, xpIntoLevel: 2500 }, false)).toBe(
			"0 XP to level 8"
		);
	});
});
