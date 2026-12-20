// bun test apps/server/src/services/stats/richest-leaderboard.test.ts
// The Richest board (#107): the `!networth` figure (credits plus the store
// value of the items owned), most first, private players left out.
import { describe, expect, test } from "bun:test";
import { InventoryItemModel, StoreItemModel } from "@hype/db";

import { netWorth } from "../game/economy/reads";
import { byNetWorth, computeRichest } from "./richest-leaderboard";
import {
	makeProfile,
	ObjectId,
	seed,
	setupStatsDatabase,
} from "./stats.fixtures";

setupStatsDatabase();

const HAT = new ObjectId();
const KEY = new ObjectId();
const FREE = new ObjectId();

async function seedStore() {
	await seed(StoreItemModel, [
		{ _id: HAT, name: "Hat", price: 1500 },
		{ _id: KEY, name: "Key", price: 250 },
		{ _id: FREE, name: "Free", price: 0 },
	]);
}

async function give(
	userId: InstanceType<typeof ObjectId>,
	itemId: InstanceType<typeof ObjectId>,
	quantity: number
) {
	await seed(InventoryItemModel, [{ itemId, quantity, userId }]);
}

describe("richest", () => {
	test("orders by net worth, then the lower SteamID", () => {
		const rows = [
			{ steamId: "b", totalCents: 10 },
			{ steamId: "c", totalCents: 30 },
			{ steamId: "a", totalCents: 10 },
		].sort(byNetWorth);
		expect(rows.map((r) => r.steamId)).toEqual(["c", "a", "b"]);
	});

	test("net worth is credits plus items, the same as !networth", async () => {
		await seedStore();
		const cash = await makeProfile({ credits: 100_000, name: "cash" });
		const hats = await makeProfile({ credits: 10, name: "hats" });
		const both = await makeProfile({ credits: 5000, name: "both" });
		const broke = await makeProfile({ credits: 0, name: "broke" });
		await give(hats.userId, HAT, 40);
		await give(hats.userId, FREE, 100);
		await give(both.userId, KEY, 2);
		await give(both.userId, KEY, 3);

		const board = await computeRichest();
		expect(board.items.map((r) => r.player.name)).toEqual([
			"cash",
			"hats",
			"both",
		]);
		expect(board.items.map((r) => r.rank)).toEqual([1, 2, 3]);
		const [, hatRow, bothRow] = board.items;
		expect(hatRow).toMatchObject({
			creditsCents: 10,
			itemsCents: 60_000,
			totalCents: 60_010,
		});
		expect(bothRow?.itemsCents).toBe(1250);
		const worths = await Promise.all(
			board.items.map((row) => netWorth(row.player.steamId))
		);
		expect(board.items.map((row) => row.totalCents)).toEqual(
			worths.map((worth) => worth?.totalCents ?? -1)
		);
		expect(board.items.some((r) => r.player.steamId === broke.steamId)).toBe(
			false
		);
		expect(Number.isNaN(Date.parse(board.computedAt))).toBe(false);
		expect(cash.steamId).toBe(board.items[0]?.player.steamId ?? "");
	});

	test("leaves out private profiles and private inventories", async () => {
		await seedStore();
		await makeProfile({ credits: 900, name: "open" });
		await makeProfile({
			credits: 9000,
			name: "hidden",
			settings: { privateProfile: true },
		});
		const vault = await makeProfile({
			credits: 1,
			name: "vault",
			settings: { privateInventory: true },
		});
		await give(vault.userId, HAT, 10);

		const board = await computeRichest();
		expect(board.items.map((r) => r.player.name)).toEqual(["open"]);
	});
});
