// bun test apps/server/src/services/stats/playtime-leaderboard.test.ts
// The Time played board (#161): this week from the day buckets, all time
// from server_playtimes, more seconds first then the lower SteamID, pages
// with `hasMore`, and the "around you" window.
import { describe, expect, test } from "bun:test";
import { GamePlaytimeDayModel, ServerPlaytimeModel } from "@hype/db";

import { daysBefore, utcDay } from "../game/players-chat/util";
import {
	aroundStart,
	byPlaytime,
	playtimeAround,
	playtimeLeaderboard,
	playtimePlace,
	playtimeRanking,
	rankFrom,
	weekStart,
} from "./playtime-leaderboard";
import { makeProfile, seed, setupStatsDatabase } from "./stats.fixtures";

setupStatsDatabase();

const sid = (n: number) => String(76_561_198_500_000_000n + BigInt(n));

const day = (n: number) => daysBefore(new Date(), n);

async function seedDays(
	rows: [steam: number, daysAgo: number, total: number][]
) {
	await seed(
		GamePlaytimeDayModel,
		rows.map(([steam, daysAgo, total]) => ({
			day: day(daysAgo),
			expiresAt: new Date(Date.now() + 40 * 86_400_000),
			steamId: sid(steam),
			total,
		}))
	);
}

async function seedTotals(rows: [steam: number, total: number][]) {
	await seed(
		ServerPlaytimeModel,
		rows.map(([steam, total]) => ({ steamId: sid(steam), total }))
	);
}

const ids = (rows: { steamId: string }[]) => rows.map((r) => r.steamId);

describe("order", () => {
	test("more seconds first, then the lower SteamID", () => {
		const rows = [
			{ seconds: 10, steamId: "b" },
			{ seconds: 30, steamId: "c" },
			{ seconds: 10, steamId: "a" },
		].sort(byPlaytime);
		expect(ids(rows)).toEqual(["c", "a", "b"]);
	});

	test("ranks continue from the page start", () => {
		expect(
			rankFrom(
				[
					{ seconds: 5, steamId: "a" },
					{ seconds: 4, steamId: "b" },
				],
				6
			).map((r) => r.rank)
		).toEqual([7, 8]);
	});

	test("a window starts 5 places above the player, never before the top", () => {
		expect(aroundStart(0)).toBe(0);
		expect(aroundStart(3)).toBe(0);
		expect(aroundStart(12)).toBe(7);
	});

	test("this week is today and the 6 UTC days before", () => {
		const now = new Date("2026-03-10T05:00:00.000Z");
		expect(weekStart(now)).toBe("2026-03-04");
		expect(utcDay(now)).toBe("2026-03-10");
	});
});

describe("this week", () => {
	test("sums the last 7 UTC days and leaves older days out", async () => {
		await seedDays([
			[1, 0, 100],
			[1, 6, 100],
			[1, 7, 5000],
			[2, 1, 150],
			[3, 2, 150],
			[4, 3, 0],
		]);
		const { hasMore, rows } = await playtimeRanking("week", 0, 10);
		expect(hasMore).toBe(false);
		expect(rows).toEqual([
			{ rank: 1, seconds: 200, steamId: sid(1) },
			{ rank: 2, seconds: 150, steamId: sid(2) },
			{ rank: 3, seconds: 150, steamId: sid(3) },
		]);
	});

	test("pages with hasMore", async () => {
		await seedDays([
			[1, 0, 400],
			[2, 0, 300],
			[3, 0, 200],
			[4, 0, 100],
		]);
		const first = await playtimeRanking("week", 0, 2);
		expect(first.hasMore).toBe(true);
		expect(ids(first.rows)).toEqual([sid(1), sid(2)]);
		const last = await playtimeRanking("week", 2, 2);
		expect(last.hasMore).toBe(false);
		expect(last.rows.map((r) => r.rank)).toEqual([3, 4]);
	});
});

describe("all time", () => {
	test("ranks server_playtimes and breaks ties at a page edge by SteamID", async () => {
		await seedTotals([
			[5, 900],
			[4, 500],
			[3, 500],
			[2, 500],
			[1, 100],
			[6, 0],
		]);
		const first = await playtimeRanking("all", 0, 2);
		expect(ids(first.rows)).toEqual([sid(5), sid(2)]);
		expect(first.hasMore).toBe(true);
		const second = await playtimeRanking("all", 2, 2);
		expect(ids(second.rows)).toEqual([sid(3), sid(4)]);
		expect(second.rows.map((r) => r.rank)).toEqual([3, 4]);
		const last = await playtimeRanking("all", 4, 2);
		expect(ids(last.rows)).toEqual([sid(1)]);
		expect(last.hasMore).toBe(false);
	});

	test("a player's place counts more seconds and lower tied SteamIDs", async () => {
		await seedTotals([
			[5, 900],
			[4, 500],
			[3, 500],
			[2, 500],
			[6, 0],
		]);
		expect(await playtimePlace("all", sid(4))).toBe(3);
		expect(await playtimePlace("all", sid(5))).toBe(0);
		expect(await playtimePlace("all", sid(6))).toBeNull();
		expect(await playtimePlace("all", sid(99))).toBeNull();
	});
});

describe("around you", () => {
	test("up to 5 above, the player, the rest below", async () => {
		await seedTotals(
			Array.from({ length: 20 }, (_, i): [number, number] => [i + 1, 1000 - i])
		);
		const rows = await playtimeAround("all", sid(9));
		expect(rows.map((r) => r.rank)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
		expect(rows[5]?.steamId).toBe(sid(9));
		const top = await playtimeAround("all", sid(2));
		expect(top[0]?.rank).toBe(1);
		expect(top).toHaveLength(10);
	});

	test("empty for a player who did not play this week", async () => {
		await seedDays([[1, 0, 100]]);
		expect(await playtimeAround("week", sid(2))).toEqual([]);
		expect((await playtimeAround("week", sid(1)))[0]?.rank).toBe(1);
	});
});

describe("site rows", () => {
	test("carry the player card, or null without a site profile", async () => {
		const profile = await makeProfile({ name: "Heavy" });
		await seedDays([
			[1, 0, 100],
			[2, 0, 50],
		]);
		await seed(GamePlaytimeDayModel, [
			{
				day: day(0),
				expiresAt: new Date(Date.now() + 86_400_000),
				steamId: profile.steamId,
				total: 500,
			},
		]);
		const rows = await playtimeLeaderboard("week", 25);
		expect(rows[0]?.player?.name).toBe("Heavy");
		expect(rows[0]?.seconds).toBe(500);
		expect(rows[1]?.player).toBeNull();
		expect(rows[1]?.steamId).toBe(sid(1));
	});
});
