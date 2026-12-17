// GET /api/social/streaks: days in a row per player, counted as on the
// profile, without private profiles.
//   cd apps/server && bun test src/services/social/play-streaks.test.ts
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mongoose, ProfileModel, ServerDisconnectModel } from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { countPlayStreaks } from "./play-streaks";

const DAY = 86_400_000;
const NOW = new Date("2026-12-16T09:00:00.000Z");
let seq = 0;

/** A player who played on each of `daysAgo` (0 = today). */
async function player(
	daysAgo: number[],
	{ isPrivate = false, seconds = 600 } = {}
): Promise<string> {
	seq += 1;
	const steamId = String(76_561_198_700_000_000n + BigInt(seq));
	await ProfileModel.collection.insertOne({
		name: `S${seq}`,
		settings: { privateProfile: isPrivate },
		steamId,
		userId: new mongoose.Types.ObjectId(),
	});
	if (daysAgo.length > 0) {
		await ServerDisconnectModel.collection.insertMany(
			daysAgo.map((ago) => ({
				createdAt: new Date(NOW.getTime() - ago * DAY),
				sessionTime: seconds,
				steamId,
			}))
		);
	}
	return steamId;
}

const range = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => from + i);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("counts the days in a row that end today or yesterday", async () => {
	const today = await player([0, 1, 2, 4, 5]);
	const yesterday = await player([1, 2]);
	// Longer than one read of 28 days, and twice on one day.
	const long = await player([...range(0, 64), 3]);
	const full = await player(range(0, 400));
	const oneDay = await player([0]);
	const over = await player([2, 3, 4]);
	const noTime = await player([0, 1, 2], { seconds: 0 });
	const hidden = await player([0, 1, 2], { isPrivate: true });

	const { streaks } = await countPlayStreaks(NOW);
	expect(streaks[today]).toBe(3);
	expect(streaks[yesterday]).toBe(2);
	expect(streaks[long]).toBe(65);
	// The profile counts over a year of play, so this list does too.
	expect(streaks[full]).toBe(371);
	for (const steamId of [oneDay, over, noTime, hidden]) {
		expect(streaks[steamId]).toBeUndefined();
	}
	expect(Object.keys(streaks)).toHaveLength(4);
});
