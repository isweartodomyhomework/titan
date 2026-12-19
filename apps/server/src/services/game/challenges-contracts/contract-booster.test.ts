// Contract Booster (#1066): `store.consume` arms 45 minutes of double progress
// on the tracked contract run. Each delta doubles after the per-event cap and
// never past the goal; it stops when it ends or on another run; no contract,
// a player job and a boost already running are refused and the unit is kept.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import {
	ContractModel,
	ContractOfferModel,
	ContractTaskModel,
	GameContractMetaModel,
	InventoryItemModel,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { grantItems } from "../../inventory/testing";
import { clearCatalogCache as clearStoreCatalog } from "../store/catalog";
import { setupGameTests } from "../testing/setup";
import {
	A,
	B,
	counters,
	DAY,
	emit,
	type Id,
	join,
	result,
	seedModules,
	setupSuite,
} from "./challenges-contracts.fixtures";

setupSuite();

beforeAll(async () => {
	await setupGameTests(["CheatCodeLock", "LoadoutSlot"]);
}, 120_000);

// Each test seeds the booster again (new _id): no stale store catalogue.
beforeEach(clearStoreCatalog);

const BOOSTER = 3999;

/** A staff contract (Kills goal 5, Damage goal 1,000,000) with two offers. */
async function seedContract() {
	const modules = await seedModules();
	const contract = await ContractModel.create({
		description: "Clean up the streets",
		enabled: true,
		name: "Street Sweeper",
	});
	await GameContractMetaModel.create({
		author: "Saxton Hale",
		contractId: contract._id,
		level: 3,
		scoreGoal: 0,
		timeLimitSeconds: 86_400,
	});
	await ContractTaskModel.insertMany([
		{
			contractId: contract._id,
			description: "Kills",
			goal: 5,
			lawModuleId: modules.kill,
		},
		{
			contractId: contract._id,
			description: "Damage",
			goal: 1_000_000,
			lawModuleId: modules.damage,
		},
	]);
	const offers = await ContractOfferModel.insertMany(
		[0, 1].map((slot) => ({
			contractId: contract._id,
			expiresAt: new Date(Date.now() + DAY + slot * 1000),
			slot,
			stockedAt: new Date(),
		}))
	);
	return {
		contractId: contract._id as Id,
		offerIds: offers.map((o) => String(o._id)),
	};
}

async function seedBooster() {
	const item = await StoreItemModel.create({
		function: "Item_ContractBooster",
		legacyId: BOOSTER,
		name: "Contract Booster",
		price: 3999,
		quality: "Rare",
		type: "Consumable",
	});
	return item._id as Id;
}

async function give(steamId: string, itemId: Id, n = 1) {
	const p = await ProfileModel.findOne({ steamId }).lean();
	await grantItems({ steamId, userId: p?.userId as Id }, itemId, n);
}

const owned = (steamId: string, itemId: Id) =>
	InventoryItemModel.countDocuments({ itemId, steamId });

async function useBooster(steamId: string) {
	const reply = await emit(
		"store.consume",
		steamId,
		{ itemRef: String(BOOSTER), slot: 1 },
		true
	);
	return reply.result;
}

async function accept(steamId: string, offerId: string) {
	const reply = await emit("contracts.accept", steamId, { offerId }, true);
	expect(reply.result?.status).toBe("applied");
	const applied = reply.result?.result as { runId: string } | undefined;
	return String(applied?.runId);
}

async function tasksOf(runId: string) {
	const rows = await ContractTaskModel.find({ runId }).lean();
	const by = (name: string) => rows.find((t) => t.description === name);
	return {
		damage: { id: String(by("Damage")?._id), progress: by("Damage")?.progress },
		kills: { id: String(by("Kills")?._id), progress: by("Kills")?.progress },
	};
}

/** Send counters over a 15 s window and wait for the result. */
async function progress(steamId: string, values: Record<string, number>) {
	const id = counters(steamId, values);
	return await result(id);
}

describe("Contract Booster (#1066)", () => {
	test("refused without a contract and on a player job; the unit is kept", async () => {
		await join(A);
		const booster = await seedBooster();
		await give(A, booster, 1);
		const none = await useBooster(A);
		expect(none?.status).toBe("rejected");
		expect(none?.code).toBe("CONTRACT_NONE");
		expect(await owned(A, booster)).toBe(1);

		const { contractId, offerIds } = await seedContract();
		await accept(A, offerIds[0] as string);
		await ContractModel.updateOne(
			{ _id: contractId },
			{ $set: { kind: "player" } }
		);
		const job = await useBooster(A);
		expect(job?.code).toBe("CONTRACT_PLAYER_JOB");
		expect(await owned(A, booster)).toBe(1);
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		expect(profile?.contractBoost ?? null).toBeNull();
	});

	test("doubles progress after the cap, never past the goal; a second is refused while it runs", async () => {
		await join(A);
		await join(B);
		const booster = await seedBooster();
		await give(A, booster, 2);
		const { offerIds } = await seedContract();
		const runA = await accept(A, offerIds[0] as string);
		const runB = await accept(B, offerIds[1] as string);

		const used = await useBooster(A);
		expect(used?.status).toBe("applied");
		expect(await owned(A, booster)).toBe(1);
		const profile = await ProfileModel.findOne({ steamId: A }).lean();
		expect(String(profile?.contractBoost?.runId)).toBe(runA);
		const left = (profile?.contractBoost?.until.getTime() ?? 0) - Date.now();
		expect(left).toBeGreaterThan(44 * 60 * 1000);
		expect(left).toBeLessThanOrEqual(45 * 60 * 1000);

		const again = await useBooster(A);
		expect(again?.status).toBe("rejected");
		expect(again?.code).toBe("CONTRACT_BOOST_ACTIVE");
		expect(await owned(A, booster)).toBe(1);

		const a = await tasksOf(runA);
		const b = await tasksOf(runB);
		// A delta over the cap (each player's first, full 15 s window): B gets
		// the cap, A twice the cap, not twice the delta.
		await progress(A, { [`contract:${runA}:${a.damage.id}`]: 900_000 });
		await progress(B, { [`contract:${runB}:${b.damage.id}`]: 900_000 });
		const capped = (await tasksOf(runB)).damage.progress ?? 0;
		expect(capped).toBeGreaterThan(0);
		expect(capped).toBeLessThan(900_000);
		expect((await tasksOf(runA)).damage.progress).toBe(2 * capped);

		// 2 kills count 4 for A, 2 for B (no booster).
		await progress(A, { [`contract:${runA}:${a.kills.id}`]: 2 });
		await progress(B, { [`contract:${runB}:${b.kills.id}`]: 2 });
		expect((await tasksOf(runA)).kills.progress).toBe(4);
		expect((await tasksOf(runB)).kills.progress).toBe(2);
		// 4 + 2×2 stops at the goal of 5.
		await progress(A, { [`contract:${runA}:${a.kills.id}`]: 2 });
		expect((await tasksOf(runA)).kills.progress).toBe(5);
	});

	test("stops when it ends or on another run", async () => {
		await join(A);
		const { offerIds } = await seedContract();
		const runA = await accept(A, offerIds[0] as string);
		const { kills } = await tasksOf(runA);
		const userId = (await ProfileModel.findOne({ steamId: A }).lean())?.userId;

		// Ended a second ago: no doubling.
		await ProfileModel.updateOne(
			{ userId },
			{
				$set: {
					contractBoost: { runId: runA, until: new Date(Date.now() - 1000) },
				},
			}
		);
		await progress(A, { [`contract:${runA}:${kills.id}`]: 1 });
		expect((await tasksOf(runA)).kills.progress).toBe(1);

		// Running, but on another run: no doubling.
		await ProfileModel.updateOne(
			{ userId },
			{
				$set: {
					contractBoost: {
						runId: offerIds[1],
						until: new Date(Date.now() + 60_000),
					},
				},
			}
		);
		await progress(A, { [`contract:${runA}:${kills.id}`]: 1 });
		expect((await tasksOf(runA)).kills.progress).toBe(2);

		// Running on this run: doubled.
		await ProfileModel.updateOne(
			{ userId },
			{ $set: { "contractBoost.runId": runA } }
		);
		await progress(A, { [`contract:${runA}:${kills.id}`]: 1 });
		expect((await tasksOf(runA)).kills.progress).toBe(4);
	});
});
