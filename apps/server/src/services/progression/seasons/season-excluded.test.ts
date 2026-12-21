// Accounts left out of the seasons by staff (#753, ./excluded.ts): off the
// live and frozen boards, no rank, no placement badge, never paid, and the next
// player moves up. They keep their season XP and level. Shared setup in
// seasons.fixtures.ts.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	mongoose,
	NotificationModel,
	PostModel,
	ProfileModel,
	SeasonBadgeModel,
	SeasonPlayerModel,
	SeasonRewardModel,
	SeasonStandingModel,
	ServerLogModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import { setSeasonExcluded } from "./excluded";
import { FREEZE_GRACE_MS, freezeSeason, runSeasonRollover } from "./freeze";
import {
	seasonAround,
	seasonCountries,
	seasonLeaderboard,
} from "./leaderboard";
import { seasonRanksOf } from "./payouts";
import { paySeasonRewards } from "./rewards";
import {
	give,
	makePlayer,
	S1_END,
	setupSeasonsDatabase,
} from "./seasons.fixtures";
import { mySeason } from "./standing";

setupSeasonsDatabase();

const AFTER_END = new Date(S1_END.getTime() + FREEZE_GRACE_MS);
const CHESTS = [
	{ legacyId: 2518, name: "Legendary Chest", quality: "legendary" },
	{ legacyId: 2517, name: "Epic Chest", quality: "epic" },
	{ legacyId: 2516, name: "Rare Chest", quality: "rare" },
	{ legacyId: 2515, name: "Uncommon Chest", quality: "uncommon" },
];
const STAFF = {
	id: new mongoose.Types.ObjectId(),
	name: "Admin",
	steamId: "1",
};

interface Player {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

/** A player with an account, in `country`. */
async function account(country = "DE"): Promise<Player> {
	const p = await makePlayer({ country });
	await UserModel.create({
		_id: p.userId,
		email: `${p.steamId}@steam.invalid`,
		name: `user-${p.steamId}`,
		steamId: p.steamId,
	});
	return p;
}

const leaveOut = (p: Player, excluded = true) =>
	setSeasonExcluded(
		STAFF,
		{ id: String(p.userId), label: `"${p.steamId}"` },
		{ excluded, reason: "proof bot account" }
	);

const gemsOf = async (p: Player) =>
	(await ProfileModel.findOne({ userId: p.userId }).lean())?.gems ?? 0;

describe("accounts left out of the seasons", () => {
	beforeAll(async () => {
		await Promise.all(
			[SeasonRewardModel, UserModel, InventoryItemModel].map((m) => m.init())
		);
	});

	beforeEach(async () => {
		await Promise.all([
			UserModel.deleteMany({}),
			StoreItemModel.deleteMany({}),
			InventoryItemModel.deleteMany({}),
			NotificationModel.deleteMany({}),
			PostModel.deleteMany({}),
			ServerLogModel.deleteMany({}),
		]);
		await StoreItemModel.create(CHESTS.map((c) => ({ ...c, type: "chest" })));
	});

	test("the flag is in the staff log and leaves the live boards, the next player moves up", async () => {
		const [bot, a, b] = [await account(), await account(), await account("SG")];
		await give(bot, 9000);
		await give(a, 5000);
		await give(b, 1000);

		expect(await leaveOut(bot)).toBe(true);
		const user = await UserModel.findById(bot.userId).lean();
		expect(user?.seasonExcluded).toBe(true);
		expect(user?.seasonExcludedReason).toBe("proof bot account");
		const log = await ServerLogModel.findOne({}).lean();
		expect(log?.message).toContain(
			`left "${bot.steamId}" out of season standings and rewards (proof bot account)`
		);

		const board = await seasonLeaderboard(1, null);
		expect(board?.items.map((r) => [r.player.steamId, r.rank])).toEqual([
			[a.steamId, 1],
			[b.steamId, 2],
		]);
		const de = await seasonLeaderboard(1, "DE");
		expect(de?.items.map((r) => [r.player.steamId, r.rank])).toEqual([
			[a.steamId, 1],
		]);
		const countries = await seasonCountries(1);
		expect(countries?.items).toEqual([
			{ code: "DE", name: "Germany", players: 1 },
			{ code: "SG", name: "Singapore", players: 1 },
		]);

		// Your place: the others rank without the bot; the bot keeps XP and level, no rank.
		expect((await mySeason(String(a.userId))).standing?.rank).toBe(1);
		const mine = (await mySeason(String(bot.userId))).standing;
		expect(mine).toMatchObject({ countryRank: null, rank: 0, xp: 9000 });
		expect(mine?.level).toBeGreaterThan(1);
		expect((await seasonAround(1, String(bot.userId), null))?.items).toEqual(
			[]
		);
		const around = await seasonAround(1, String(b.userId), null);
		expect(around?.items.map((r) => r.rank)).toEqual([1, 2]);

		// Put back: ranked again.
		await leaveOut(bot, false);
		expect((await mySeason(String(bot.userId))).standing?.rank).toBe(1);
		expect(await ServerLogModel.countDocuments({})).toBe(2);
	});

	test("the freeze and the payout run over the other players, once", async () => {
		const [bot, a, b] = [await account(), await account(), await account()];
		await give(bot, 9000);
		await give(a, 5000);
		await give(b, 1000);
		await leaveOut(bot);

		const run = await runSeasonRollover(AFTER_END);
		expect(run.paid).toEqual([{ paid: 2, season: 1, skipped: 0 }]);
		// a moved up to #1 and is paid as #1; b as #2.
		expect(await gemsOf(a)).toBe(10_000);
		expect(await gemsOf(b)).toBe(6000);
		expect(await gemsOf(bot)).toBe(0);
		expect(await seasonRanksOf(bot.steamId)).toEqual([]);
		expect(await SeasonRewardModel.countDocuments({ userId: bot.userId })).toBe(
			0
		);

		// No standing and no placement badge; the level badge and the XP stay.
		expect(
			await SeasonStandingModel.countDocuments({ userId: bot.userId })
		).toBe(0);
		const badges = await SeasonBadgeModel.find({ userId: bot.userId }).lean();
		expect(badges.every((x) => x.kind.startsWith("level"))).toBe(true);
		expect(badges.length).toBeGreaterThan(0);
		const xp = await SeasonPlayerModel.findOne({ userId: bot.userId }).lean();
		expect(xp?.xp).toBe(9000);
		const frozen = await seasonLeaderboard(1, null);
		expect(frozen?.items.map((r) => [r.player.steamId, r.rank])).toEqual([
			[a.steamId, 1],
			[b.steamId, 2],
		]);

		// Again: nothing more is paid.
		await runSeasonRollover(new Date(AFTER_END.getTime() + 300_000));
		expect(await gemsOf(a)).toBe(10_000);
		expect(await SeasonRewardModel.countDocuments({})).toBe(2);
	});

	test("left out after the freeze: the frozen place is kept but not paid", async () => {
		const [late, a] = [await account(), await account()];
		await give(late, 9000);
		await give(a, 5000);
		// Freeze only, then the flag, then the payout.
		await freezeSeason(1, { now: AFTER_END });
		await leaveOut(late);

		expect(await paySeasonRewards(1, { now: AFTER_END })).toEqual({
			paid: 1,
			season: 1,
			skipped: 1,
		});
		const rows = await SeasonRewardModel.find({}).sort({ rank: 1 }).lean();
		expect(rows.map((r) => [r.rank, r.status, r.skip ?? null])).toEqual([
			[1, "skipped", "excluded"],
			[2, "paid", null],
		]);
		expect(await gemsOf(late)).toBe(0);
		expect(await gemsOf(a)).toBe(6000);
	});
});
