// Each class contract's own title and name tag (#749, ./rank-contract-trophies.ts):
// the items are made once and cannot be traded or bought, a new ladder pays
// them, the one-time move puts live contracts on them, gives both to past
// finishers once (never a second copy) and the undo takes them back.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_rank_trophies?replicaSet=rs0 \
//      bun test src/services/game/challenges-contracts/rank-contract-trophies.test.ts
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
	InventoryItemModel,
	LawModuleModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { clearGameDb, setupGameTests } from "../testing/setup";
import {
	ensureRankNameTags,
	firstLadderPay,
	rankRewardItems,
	rankRewardRows,
} from "./rank-contract-rewards";
import {
	addContractTrophiesOnce,
	CONTRACT_TROPHIES_MIGRATION_ID,
	ensureContractTrophies,
	removeContractTrophies,
} from "./rank-contract-trophies";
import { RANK_CONTRACTS } from "./rank-contracts-data";
import { seedRankContracts } from "./rank-contracts-seed";

setDefaultTimeout(30_000);

beforeAll(async () => {
	await setupGameTests([
		"Contract",
		"ContractRun",
		"GameContractMeta",
		"GameContractReward",
		"InventoryItem",
		"ItemHistory",
		"Profile",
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

/** Puts every ladder contract on the first raised ladder's rows (live on 20 Dec). */
async function firstLadder() {
	const items = await rankRewardItems();
	const tags = await ensureRankNameTags();
	for (const seed of RANK_CONTRACTS) {
		// biome-ignore lint/performance/noAwaitInLoops: 12 contracts in a test
		const contract = await ContractModel.findOne({ name: seed.name }).lean();
		const contractId = contract?._id;
		await GameContractRewardModel.deleteMany({ contractId });
		await GameContractRewardModel.insertMany(
			rankRewardRows(firstLadderPay(seed.tier), items, tags).map((r) => ({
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

async function ownedNames(userId: mongoose.Types.ObjectId) {
	const rows = await InventoryItemModel.find({ userId }).lean();
	const items = await StoreItemModel.find({
		_id: { $in: rows.map((r) => r.itemId) },
	}).lean();
	return rows
		.map((r) =>
			String(items.find((i) => String(i._id) === String(r.itemId))?.name)
		)
		.sort((a, b) => a.localeCompare(b));
}

const hundred = RANK_CONTRACTS.find((c) => c.name === "The Hundred Year Hunt");
const sClass = RANK_CONTRACTS.find((c) => c.tier === "s");

describe("ensureContractTrophies", () => {
	test("a title and a name tag per contract, made once, none for sale", async () => {
		const first = await ensureContractTrophies();
		const again = await ensureContractTrophies();
		expect([...again].map(([k, v]) => `${k}:${v.title}:${v.nameTag}`)).toEqual(
			[...first].map(([k, v]) => `${k}:${v.title}:${v.nameTag}`)
		);
		const made = await StoreItemModel.find({
			type: { $in: ["Player Title", "Limited Name Tag"] },
		}).lean();
		expect(made).toHaveLength(RANK_CONTRACTS.length * 2);
		expect(new Set(made.map((i) => i.name)).size).toBe(made.length);
		for (const item of made) {
			expect(item.price).toBe(0);
			expect(item.isTradable || item.isMarketable || item.isGiftable).toBe(
				false
			);
		}
	});

	test("keeps the first ladder's rank name tags", async () => {
		const tags = await ensureRankNameTags();
		const trophies = await ensureContractTrophies();
		expect(String(trophies.get("The Hundred Year Hunt")?.nameTag)).toBe(
			String(tags.get("year100"))
		);
	});
});

describe("seed", () => {
	test("a new ladder pays each contract's own title and name tag", async () => {
		await ladder();
		expect(await rowsOf("The Hundred Year Hunt")).toEqual([
			"2301 x12000",
			"2302 x2000000",
			"2303 x35000",
			"2518 x3",
			"Name Tag: Centurion x1",
			"Title: Hundred Year Legend x1",
		]);
	});
});

describe("addContractTrophiesOnce", () => {
	test("moves live contracts once, pays past finishers once, and undoes", async () => {
		await ladder();
		await firstLadder();
		const hunt = await ContractModel.findOne({ name: hundred?.name }).lean();
		const userId = new mongoose.Types.ObjectId();
		await ProfileModel.create({
			name: "finisher",
			steamId: "76561198000000001",
			userId,
		});
		await ContractRunModel.create([
			{ contractId: hunt?._id, status: "rewarded", userId },
			// A second finished run pays nothing twice.
			{ contractId: hunt?._id, status: "rewarded", userId },
			// An unfinished run pays nothing.
			{
				contractId: hunt?._id,
				status: "active",
				userId: new mongoose.Types.ObjectId(),
			},
		]);
		// They already own the first ladder's Centurion tag from that run.
		const tags = await ensureRankNameTags();
		await InventoryItemModel.create({
			itemId: tags.get("year100"),
			quantity: 1,
			serial: 1,
			steamId: "76561198000000001",
			userId,
		});
		// Staff raised the credits of one S Class contract by hand.
		const edited = await ContractModel.findOne({ name: sClass?.name }).lean();
		const credits = await StoreItemModel.findOne({ legacyId: 2301 }).lean();
		await GameContractRewardModel.updateOne(
			{ contractId: edited?._id, itemId: credits?._id },
			{ $set: { quantity: 140 } }
		);

		const report = await addContractTrophiesOnce();
		expect(report?.lacking).toEqual([]);
		expect(report?.edited).toEqual([sClass?.name ?? ""]);
		expect(report?.moved).toHaveLength(RANK_CONTRACTS.length - 1);
		expect(report?.given).toBe(1);
		expect(await rowsOf("The Hundred Year Hunt")).toEqual([
			"2301 x12000",
			"2302 x2000000",
			"2303 x35000",
			"2518 x3",
			"Name Tag: Centurion x1",
			"Title: Hundred Year Legend x1",
		]);
		expect(await ownedNames(userId)).toEqual([
			"Name Tag: Centurion",
			"Title: Hundred Year Legend",
		]);
		expect(await addContractTrophiesOnce()).toBeNull();

		const undo = await removeContractTrophies();
		expect(undo.taken).toBe(1);
		expect(undo.contracts).toBe(RANK_CONTRACTS.length - 1);
		expect(await ownedNames(userId)).toEqual(["Name Tag: Centurion"]);
		expect(await rowsOf("The Hundred Year Hunt")).toEqual([
			"2301 x12000",
			"2302 x2000000",
			"2303 x35000",
			"2518 x3",
			"Name Tag: Centurion x1",
		]);
		expect(
			await mongoose.connection
				.collection<{ _id: string }>("data_migrations")
				.countDocuments({ _id: CONTRACT_TROPHIES_MIGRATION_ID })
		).toBe(0);
	});
});
