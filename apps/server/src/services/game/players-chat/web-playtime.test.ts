// Active time on titan.tf and in the launcher toward the weekly rewards
// (#1206): one credit a minute however many tabs beat, none while a game
// session is open, the daily cap, and tiers granted once from web time alone
// or from game and web time together.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	GamePlaytimeDayModel,
	GamePresenceModel,
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
	WebPlaytimeDayModel,
} from "@hype/db";

import { A, resetPlayersChat, setupPlayersChat } from "./testing";
import { DAY_MS, daysBefore, utcDay } from "./util";
import {
	announceLine,
	creditWebMinute,
	minuteOf,
	WEB_CREDIT_SECONDS,
	WEB_SECONDS_PER_DAY,
} from "./web-playtime";
import { mergeDaySeconds, weeklySeconds } from "./weekly-time";

const H = 3600;
// Mid-day, so a test never crosses midnight UTC.
const NOW = new Date(`${utcDay(new Date())}T12:00:30.000Z`);
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

let userId = "";

beforeAll(async () => {
	await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
	await StoreItemModel.create([
		{ legacyId: 2517, name: "Epic Chest", quality: "Epic" },
		{ legacyId: 2518, name: "Legendary Chest", quality: "Legendary" },
		{ legacyId: 3473, name: "Supply Drop Fragments", quality: "Legendary" },
	]);
	const id = new mongoose.Types.ObjectId();
	await ProfileModel.create({ name: "Alice", steamId: A, userId: id });
	userId = String(id);
});

async function seedWeb(day: string, seconds: number) {
	await WebPlaytimeDayModel.create({
		day,
		expiresAt: new Date(NOW.getTime() + 30 * DAY_MS),
		seconds,
		steamId: A,
	});
}

async function seedGame(day: string, seconds: number) {
	await GamePlaytimeDayModel.create({
		day,
		expiresAt: new Date(NOW.getTime() + 30 * DAY_MS),
		red: seconds,
		steamId: A,
		total: seconds,
	});
}

const webToday = async () =>
	(await WebPlaytimeDayModel.findOne({ day: utcDay(NOW), steamId: A }).lean())
		?.seconds ?? 0;

describe("web active time", () => {
	test("credits one minute a minute, however many tabs beat", async () => {
		const first = await creditWebMinute(userId, NOW);
		expect(first).toMatchObject({ credited: true, skipped: null });
		expect(first.weeklySeconds).toBe(WEB_CREDIT_SECONDS);
		// Another tab, the same minute.
		const again = await creditWebMinute(
			userId,
			new Date(NOW.getTime() + 20_000)
		);
		expect(again).toMatchObject({ credited: false, skipped: "minute" });
		const next = await creditWebMinute(userId, later(1));
		expect(next.credited).toBe(true);
		expect(await webToday()).toBe(2 * WEB_CREDIT_SECONDS);
		const bucket = await WebPlaytimeDayModel.findOne({ steamId: A }).lean();
		expect(bucket?.lastMinute).toBe(minuteOf(later(1)));
	});

	test("concurrent beats of one minute credit it once", async () => {
		const results = await Promise.all(
			[0, 1, 2, 3].map(() => creditWebMinute(userId, NOW))
		);
		expect(results.filter((r) => r.credited)).toHaveLength(1);
		expect(await webToday()).toBe(WEB_CREDIT_SECONDS);
	});

	test("never while a game session counts the time", async () => {
		await GamePresenceModel.create({
			installId: "install-1",
			lastSeenAt: new Date(NOW.getTime() - 60_000),
			serverId: new mongoose.Types.ObjectId(),
			sessionId: "install-1:1",
			startedAt: new Date(NOW.getTime() - 30 * 60_000),
			steamId: A,
		});
		const res = await creditWebMinute(userId, NOW);
		expect(res).toMatchObject({ credited: false, skipped: "game" });
		expect(await webToday()).toBe(0);
		// Left the server: the site counts again.
		await GamePresenceModel.updateMany({}, { $set: { endedAt: NOW } });
		expect((await creditWebMinute(userId, later(1))).credited).toBe(true);
	});

	test("stops at the daily cap", async () => {
		await seedWeb(utcDay(NOW), WEB_SECONDS_PER_DAY);
		const res = await creditWebMinute(userId, NOW);
		expect(res).toMatchObject({ credited: false, skipped: "cap" });
		expect(await webToday()).toBe(WEB_SECONDS_PER_DAY);
	});

	test("web time alone reaches 10 h and grants the tier once", async () => {
		await seedWeb(daysBefore(NOW, 1), WEB_SECONDS_PER_DAY);
		await seedWeb(
			utcDay(NOW),
			10 * H - WEB_SECONDS_PER_DAY - WEB_CREDIT_SECONDS
		);
		const res = await creditWebMinute(userId, NOW);
		expect(res.weeklySeconds).toBe(10 * H);
		expect(res.granted.map((t) => t.tier)).toEqual(["h10"]);
		expect(res.granted[0]?.items[0]).toMatchObject({
			name: "Epic Chest",
			quality: "Epic",
		});
		const profile = await ProfileModel.findOne({ steamId: A }).lean<{
			weekly?: Record<string, number>;
		}>();
		expect(profile?.weekly?.h5).toBe(1);
		const items = await InventoryItemModel.countDocuments({ steamId: A });
		expect(items).toBeGreaterThan(0);
		const next = await creditWebMinute(userId, later(1));
		expect(next.credited).toBe(true);
		expect(next.granted).toEqual([]);
		expect(await InventoryItemModel.countDocuments({ steamId: A })).toBe(items);
	});

	test("game and web time add up to one weekly sum", async () => {
		await seedGame(daysBefore(NOW, 2), 9 * H);
		await seedWeb(utcDay(NOW), H - WEB_CREDIT_SECONDS);
		const res = await creditWebMinute(userId, NOW);
		expect(res.weeklySeconds).toBe(10 * H);
		expect(res.granted.map((t) => t.tier)).toEqual(["h10"]);
		expect(await weeklySeconds(A, NOW)).toBe(10 * H);
	});

	test("time older than 7 days does not count", async () => {
		await seedWeb(daysBefore(NOW, 7), 5 * H);
		await seedGame(daysBefore(NOW, 6), 2 * H);
		expect(await weeklySeconds(A, NOW)).toBe(2 * H);
	});
});

describe("weekly sum and wording", () => {
	test("web time only fills a day up to 24 h", () => {
		expect(
			mergeDaySeconds(
				[
					{ day: "2026-12-20", seconds: 20 * H },
					{ day: "2026-12-21", seconds: 2 * H },
				],
				[
					{ day: "2026-12-20", seconds: 8 * H },
					{ day: "2026-12-21", seconds: H },
				]
			)
		).toBe(24 * H + 3 * H);
		expect(mergeDaySeconds([], [{ day: "2026-12-21", seconds: -5 }])).toBe(0);
		// Game time is never cut, even on a day a counter over-reported.
		expect(
			mergeDaySeconds(
				[{ day: "2026-12-20", seconds: 30 * H }],
				[{ day: "2026-12-20", seconds: H }]
			)
		).toBe(30 * H);
	});

	test("the announcement uses the plugin's words", () => {
		expect(announceLine("Alice", 25, { name: "Legendary Chest", qty: 1 })).toBe(
			"Alice has earned from playing 25 hours this week: Legendary Chest"
		);
		expect(announceLine("", 50, { name: "Supply Drop Fragment", qty: 5 })).toBe(
			"Someone has earned from playing 50 hours this week: Supply Drop Fragment (x5)"
		);
	});
});
