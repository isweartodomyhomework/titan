// Seeds the class contract ladder's starting contracts (./rank-contracts-data.ts):
// the contract, its game meta (class, rank, 5 stars, the rank's default time
// limit), task templates and rewards. Idempotent by name and rank: a contract
// that exists is left as staff left it. A contract whose objective module or
// reward item is missing from this database is skipped and reported, never
// half written. `seedRankContractsOnce` (job `seed-rank-contracts`) runs it
// once per database, so the ladder needs no manual deploy step.
import {
	ContractModel,
	ContractTaskModel,
	GameContractMetaModel,
	GameContractRewardModel,
	LawModuleModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { taskFilter } from "../../progression/contract-templates";
import {
	RANK_CONTRACT_AUTHOR,
	RANK_CONTRACTS,
	type RankContractSeed,
} from "./rank-contracts-data";
import { LEGACY_REWARD_IDS } from "./rewards";

type Id = mongoose.Types.ObjectId;

export interface RankSeedReport {
	created: string[];
	/** Contract ids of `created`, in the same order. */
	createdIds: Id[];
	existing: string[];
	/** Name and what this database lacks for it. */
	skipped: { missing: string[]; name: string }[];
}

const DAY_SECONDS = 86_400;

/** Ids of the reward items and objective modules the seed needs, by key. */
async function lookups() {
	const codes = [
		...new Set(RANK_CONTRACTS.flatMap((c) => c.tasks.map((t) => t.module))),
	];
	const [modules, items] = await Promise.all([
		LawModuleModel.find({ code: { $in: codes } }, { code: 1 }).lean(),
		StoreItemModel.find(
			{ legacyId: { $in: Object.values(LEGACY_REWARD_IDS) } },
			{ legacyId: 1 }
		).lean(),
	]);
	return {
		items: new Map(items.map((i) => [Number(i.legacyId), i._id as Id])),
		modules: new Map(modules.map((m) => [String(m.code), m._id as Id])),
	};
}

type Lookups = Awaited<ReturnType<typeof lookups>>;

function rewardRows(seed: RankContractSeed, items: Lookups["items"]) {
	const wanted: [number, number][] = [
		[LEGACY_REWARD_IDS.credits, seed.rewards.credits],
		[LEGACY_REWARD_IDS.xp, seed.rewards.xp],
		[LEGACY_REWARD_IDS.gems, seed.rewards.gems ?? 0],
	];
	return wanted
		.filter(([, quantity]) => quantity > 0)
		.map(([legacyId, quantity]) => ({
			itemId: items.get(legacyId),
			legacyId,
			quantity,
		}));
}

function missingFor(seed: RankContractSeed, found: Lookups): string[] {
	const modules = seed.tasks
		.map((t) => t.module)
		.filter((code) => !found.modules.has(code))
		.map((code) => `LAW module "${code}"`);
	const items = rewardRows(seed, found.items)
		.filter((r) => !r.itemId)
		.map((r) => `reward item ${r.legacyId}`);
	return [...new Set([...modules, ...items])];
}

async function exists(seed: RankContractSeed): Promise<boolean> {
	const named = await ContractModel.find(
		{ name: seed.name },
		{ _id: 1 }
	).lean();
	if (named.length === 0) {
		return false;
	}
	return Boolean(
		await GameContractMetaModel.exists({
			category: "class",
			contractId: { $in: named.map((c) => c._id) },
			tier: seed.tier,
		})
	);
}

async function create(
	seed: RankContractSeed,
	found: Lookups,
	enabled: boolean
): Promise<Id> {
	const tasks = seed.tasks.map((t) => {
		const input = {
			description: t.description,
			gamemode: "",
			goal: t.goal,
			lawModuleId: String(found.modules.get(t.module)),
			map: "",
			parameters: t.parameters ?? "",
		};
		return { filter: taskFilter(input), input };
	});
	return await withTransaction(async (session) => {
		const [contract] = await ContractModel.create(
			[
				{
					chance: seed.offer.chance,
					description: seed.description,
					enabled,
					expireSeconds: seed.offer.days * DAY_SECONDS,
					maxQuantity: seed.offer.copies,
					name: seed.name,
				},
			],
			{ session }
		);
		if (!contract) {
			throw new Error(`seed ${seed.name}: contract insert failed`);
		}
		const contractId = contract._id;
		await GameContractMetaModel.create(
			[
				{
					author: RANK_CONTRACT_AUTHOR,
					category: "class",
					contractId,
					level: 5,
					minLevel: 0,
					scoreGoal: 0,
					tier: seed.tier,
					timeLimitSeconds: 0,
				},
			],
			{ session }
		);
		await ContractTaskModel.insertMany(
			tasks.map(({ filter, input }) => ({
				contractId,
				data: {
					gamemode: input.gamemode,
					map: input.map,
					parameters: input.parameters,
				},
				description: input.description,
				filter,
				goal: input.goal,
				lawModuleId: input.lawModuleId,
				progress: 0,
			})),
			{ session }
		);
		await GameContractRewardModel.insertMany(
			rewardRows(seed, found.items).map((r) => ({
				contractId,
				itemId: r.itemId,
				quantity: r.quantity,
			})),
			{ session }
		);
		return contractId;
	});
}

/** Creates every seed contract that is missing (enabled unless told not to). */
export async function seedRankContracts(
	options: { enabled?: boolean } = {}
): Promise<RankSeedReport> {
	const found = await lookups();
	const report: RankSeedReport = {
		created: [],
		createdIds: [],
		existing: [],
		skipped: [],
	};
	for (const seed of RANK_CONTRACTS) {
		// biome-ignore lint/performance/noAwaitInLoops: 12 contracts, one transaction each, in ladder order
		if (await exists(seed)) {
			report.existing.push(seed.name);
			continue;
		}
		const missing = missingFor(seed, found);
		if (missing.length > 0) {
			report.skipped.push({ missing, name: seed.name });
			continue;
		}
		report.createdIds.push(await create(seed, found, options.enabled ?? true));
		report.created.push(seed.name);
	}
	return report;
}

/** `data_migrations` marker of the ladder seed. */
export const RANK_SEED_MIGRATION_ID = "rank-contracts-ladder";

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/**
 * The ladder seed as a one-time data migration: enabled contracts, then a
 * marker once every contract exists, so a contract staff delete later is
 * never written again. A run that had to skip a contract (this database lacks
 * its module or reward item) leaves no marker and the next run tries again.
 * Null: the marker says it is done.
 */
export async function seedRankContractsOnce(): Promise<RankSeedReport | null> {
	if (await markers().findOne({ _id: RANK_SEED_MIGRATION_ID })) {
		return null;
	}
	const report = await seedRankContracts();
	if (report.skipped.length === 0) {
		await markers().updateOne(
			{ _id: RANK_SEED_MIGRATION_ID },
			{ $setOnInsert: { at: new Date(), changed: report.created.length } },
			{ upsert: true }
		);
	}
	return report;
}
