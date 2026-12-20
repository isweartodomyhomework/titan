// Class contract rewards (#749, ./rank-contract-rewards.ts): the rank name
// tags (untradable, not in the shop, made once) and the one-time upgrade of
// ladder contracts that still pay the first ladder's rewards. A contract
// staff changed is left alone; a database that lacks a chest changes nothing.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_rank_rewards?replicaSet=rs0 \
//      bun test src/services/game/challenges-contracts/rank-contract-rewards.test.ts
import {
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	ContractModel,
	ContractRunModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../testing/setup";
import {
	ensureRankNameTags,
	OLD_RANK_REWARDS,
	RANK_NAME_TAGS,
	RANK_REWARDS_MIGRATION_ID,
	rankRewardItems,
	rankRewardRows,
	upgradeRankRewardsOnce,
} from "./rank-contract-rewards";
import { RANK_CONTRACTS } from "./rank-contracts-data";
import { seedRankContracts } from "./rank-contracts-seed";

setDefaultTimeout(30_000);

beforeAll(async () => {
	await setupGameTests([
		"Contract",
		"ContractRun",
		"GameContractMeta",
		"GameContractReward",
		"StoreItem",
	]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

async function ladder() {
	await StoreItemModel.insertMany([
		{ legacyId: 2301, name: "Credits", quality: "Mythic", type: "Display" },
		{ legacyId: 2302, name: "XP", quality: "Mythic", type: "Display" },
		{ legacyId: 2303, name: "Gems", quality: "Mythic", type: "Display" },
		{ legacyId: 2516, name: "Chest", quality: "Rare", type: "Miscellaneous" },
		{ legacyId: 2517, name: "Chest", quality: "Epic", type: "Miscellaneous" },
		{
			legacyId: 2518,
			name: "Chest",
			quality: "Legendary",
			type: "Miscellaneous",
		},
	]);
	const codes = [
		...new Set(RANK_CONTRACTS.flatMap((c) => c.tasks.map((t) => t.module))),
	];
	await LawModuleModel.insertMany(codes.map((code) => ({ code })));
	const report = await seedRankContracts();
	expect(report.created).toHaveLength(RANK_CONTRACTS.length);
}

/** Puts every ladder contract back on the first ladder's reward rows. */
async function oldRewards() {
	const items = await rankRewardItems();
	const tags = await ensureRankNameTags();
	for (const seed of RANK_CONTRACTS) {
		// biome-ignore lint/performance/noAwaitInLoops: 12 contracts in a test
		const contract = await ContractModel.findOne({ name: seed.name }).lean();
		const contractId = contract?._id;
		await GameContractRewardModel.deleteMany({ contractId });
		await GameContractRewardModel.insertMany(
			rankRewardRows(OLD_RANK_REWARDS[seed.tier], items, tags).map((r) => ({
				contractId,
				itemId: r.itemId,
				quantity: r.quantity,
			}))
		);
	}
}

async function rowsOf(name: string) {
	const contract = await ContractModel.findOne({ name }).lean();
	const rows = await GameContractRewardModel.find({
		contractId: contract?._id,
	}).lean();
	const items = await StoreItemModel.find({
		_id: { $in: rows.map((r) => r.itemId) },
	}).lean();
	const label = (id: unknown) => {
		const item = items.find((i) => String(i._id) === String(id));
		return item?.legacyId ? String(item.legacyId) : String(item?.name);
	};
	return rows
		.map((r) => `${label(r.itemId)} x${r.quantity}`)
		.sort((a, b) => a.localeCompare(b));
}

describe("rank name tags", () => {
	test("made once, untradable and out of the shop", async () => {
		const first = await ensureRankNameTags();
		const again = await ensureRankNameTags();
		const ids = (made: Map<string, unknown>) =>
			[...made].map(([key, id]) => `${key}:${String(id)}`);
		expect(ids(again)).toEqual(ids(first));
		const tags = await StoreItemModel.find({
			type: "Limited Name Tag",
		}).lean();
		expect(tags.map((t) => t.name).sort()).toEqual(
			Object.values(RANK_NAME_TAGS)
				.map((t) => t.name)
				.sort()
		);
		for (const tag of tags) {
			expect(tag.price).toBe(0);
			expect(tag.isTradable || tag.isMarketable || tag.isGiftable).toBe(false);
		}
	});
});

describe("upgradeRankRewardsOnce", () => {
	test("moves old rewards to the new ones once, leaving staff edits alone", async () => {
		await ladder();
		await oldRewards();
		expect(await rowsOf("The Hundred Year Hunt")).toEqual([
			"2301 x1000",
			"2302 x250000",
			"2303 x100",
		]);
		// Staff raised the credits of one S Class contract by hand.
		const edited = RANK_CONTRACTS.find((c) => c.tier === "s");
		const sClass = await ContractModel.findOne({ name: edited?.name }).lean();
		const credits = await StoreItemModel.findOne({ legacyId: 2301 }).lean();
		await GameContractRewardModel.updateOne(
			{ contractId: sClass?._id, itemId: credits?._id },
			{ $set: { quantity: 40 } }
		);
		await ContractRunModel.create({
			contractId: sClass?._id,
			status: "rewarded",
		});

		const report = await upgradeRankRewardsOnce();
		expect(report?.edited).toEqual([edited?.name ?? ""]);
		expect(report?.upgraded).toHaveLength(RANK_CONTRACTS.length - 1);
		expect(report?.paidOld).toBe(1);
		expect(report?.lacking).toEqual([]);
		expect(await rowsOf("The Hundred Year Hunt")).toEqual([
			"2301 x12000",
			"2302 x2000000",
			"2303 x35000",
			"2518 x3",
			"Name Tag: Centurion x1",
		]);
		expect(await rowsOf(edited?.name ?? "")).toEqual([
			"2301 x40",
			"2302 x5000",
		]);

		expect(await upgradeRankRewardsOnce()).toBeNull();
		const marker = await mongoose.connection
			.collection<{ _id: string; changed: number }>("data_migrations")
			.findOne({ _id: RANK_REWARDS_MIGRATION_ID });
		expect(marker?.changed).toBe(RANK_CONTRACTS.length - 1);
	});

	test("a database without a chest changes nothing and tries again", async () => {
		await ladder();
		await oldRewards();
		await StoreItemModel.deleteOne({ legacyId: 2516 });

		const report = await upgradeRankRewardsOnce();
		expect(report?.lacking).toEqual(["item 2516"]);
		expect(report?.upgraded).toEqual([]);
		expect(await rowsOf("The Hundred Year Hunt")).toEqual([
			"2301 x1000",
			"2302 x250000",
			"2303 x100",
		]);
		expect(
			await mongoose.connection
				.collection<{ _id: string }>("data_migrations")
				.countDocuments({ _id: RANK_REWARDS_MIGRATION_ID })
		).toBe(0);
	});
});
