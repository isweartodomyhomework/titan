// Each class contract's own title and name tag (#749, 20 Dec owner ask: "every
// class contract should come with its own unique title and name tag, like the
// jobs"). The words and colours live in ./rank-contracts-data.ts; this file
// makes the store items, the contract's reward rows, and the one-time move of
// live contracts (job `add-contract-trophies`), which also gives both to every
// player who finished the contract before.
//
// Both items are untradable, unmarketable, not giftable and priced 0, so the
// only way to own one is to finish that contract. The three rank name tags of
// the first raised ladder (Grand Questor, Decade Hunter, Centurion) are kept:
// each is now the name tag of one contract of its rank, found by its name.
//
// Undo: `removeContractTrophies()` takes back every copy the move gave (the
// `contract_trophy_grants` records), puts each contract's rows back to the
// first ladder's pay (`firstLadderPay`) and drops the marker.
import {
	TITLE_ITEM_IMAGE,
	TITLE_ITEM_TYPE,
	TITLE_NAME_PREFIX,
} from "@hype/contracts/player-titles";
import {
	ContractRunModel,
	GameContractRewardModel,
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { createCopies, endCopies } from "../../inventory/item-gateway";
import { invalidateItemCaches } from "../../inventory/staff-items/audit";
import {
	ensureRankNameTags,
	firstLadderPay,
	type Id,
	NAME_TAG_PREFIX,
	NAME_TAG_TYPE,
	type RankRewardRow,
	rankRewardItems,
	rankRewardRows,
	sameRows,
	seedContractId,
	TAG_IMAGE,
} from "./rank-contract-rewards";
import {
	RANK_CONTRACTS,
	RANK_TROPHY_QUALITY,
	type RankContractSeed,
} from "./rank-contracts-data";

/** Store ids of a contract's own title and name tag. */
export interface TrophyIds {
	nameTag: Id;
	title: Id;
}

/** The store items of a contract's title and name tag, as they are made. */
export function trophyItems(seed: RankContractSeed) {
	const common = {
		isGiftable: false,
		isMarketable: false,
		isTradable: false,
		maxLevel: 100,
		minLevel: 1,
		price: 0,
		quality: RANK_TROPHY_QUALITY[seed.tier],
	};
	return {
		nameTag: {
			...common,
			description: `Paid only for finishing the class contract ${seed.name}.`,
			function: seed.trophies.nameTag.colour,
			image: TAG_IMAGE,
			loadoutSlot: 3,
			name: `${NAME_TAG_PREFIX}${seed.trophies.nameTag.name}`,
			type: NAME_TAG_TYPE,
		},
		title: {
			...common,
			description: `Paid only for finishing the class contract ${seed.name}.`,
			function: seed.trophies.title.colour,
			image: TITLE_ITEM_IMAGE,
			name: `${TITLE_NAME_PREFIX}${seed.trophies.title.text}`,
			type: TITLE_ITEM_TYPE,
		},
	};
}

/** The item named `doc.name` of `doc.type`, made from `doc` when missing. */
async function findOrMake(doc: {
	name: string;
	type: string;
}): Promise<{ id: Id; made: boolean }> {
	const found = await StoreItemModel.findOne(
		{ name: doc.name, type: doc.type },
		{ _id: 1 }
	).lean();
	if (found) {
		return { id: found._id as Id, made: false };
	}
	const created = await StoreItemModel.create(doc);
	return { id: created._id as Id, made: true };
}

/**
 * Finds or makes every contract's title and name tag, by contract name. Runs
 * inside a job (the scheduler's lock), so two runs never make the same item
 * twice.
 */
export async function ensureContractTrophies(): Promise<
	Map<string, TrophyIds>
> {
	const out = new Map<string, TrophyIds>();
	let made = false;
	for (const seed of RANK_CONTRACTS) {
		const docs = trophyItems(seed);
		// biome-ignore lint/performance/noAwaitInLoops: 24 items, found or made once
		const title = await findOrMake(docs.title);
		const nameTag = await findOrMake(docs.nameTag);
		out.set(seed.name, { nameTag: nameTag.id, title: title.id });
		made = made || title.made || nameTag.made;
	}
	if (made) {
		invalidateItemCaches();
	}
	return out;
}

/** Reward rows of a contract: its rank's pay, then its title and name tag. */
export function contractRewardRows(
	seed: RankContractSeed,
	items: ReadonlyMap<number, Id>,
	trophies: ReadonlyMap<string, TrophyIds>
): RankRewardRow[] {
	const own = trophies.get(seed.name);
	return [
		...rankRewardRows(seed.rewards, items, new Map()),
		{ itemId: own?.title, label: `title of ${seed.name}`, quantity: 1 },
		{ itemId: own?.nameTag, label: `name tag of ${seed.name}`, quantity: 1 },
	];
}

/** `data_migrations` marker of the move. */
export const CONTRACT_TROPHIES_MIGRATION_ID = "rank-contract-trophies-749";

/** One copy the move gave a past finisher: `_id` is `<userId>:<itemId>`. */
interface TrophyGrant {
	_id: string;
	at: Date;
	contractId: Id;
	copyId: Id;
	itemId: Id;
	userId: Id;
}

const grantsCollection = () =>
	mongoose.connection.collection<TrophyGrant>("contract_trophy_grants");

export interface ContractTrophiesReport {
	/** Contracts whose rewards staff changed: left as they are. */
	edited: string[];
	/** Copies given to players who had finished a contract before. */
	given: number;
	/** What this database lacks to pay the new rows (nothing changed then). */
	lacking: string[];
	/** Seed contracts this database does not have. */
	missing: string[];
	moved: string[];
}

/** Gives `userId` one copy of `itemId` unless a grant or a copy exists. */
async function giveOnce(
	userId: Id,
	itemId: Id,
	contractId: Id,
	session: mongoose.ClientSession
): Promise<boolean> {
	const grants = grantsCollection();
	const key = `${String(userId)}:${String(itemId)}`;
	if (await grants.findOne({ _id: key }, { session })) {
		return false;
	}
	if (await InventoryItemModel.exists({ itemId, userId }).session(session)) {
		return false;
	}
	const profile = await ProfileModel.findOne(
		{ userId },
		{ steamId: 1 },
		{ session }
	).lean<{ steamId?: string | null }>();
	const [ids] = await createCopies(
		[
			{
				itemId,
				owner: { steamId: profile?.steamId ?? "", userId },
				quantity: 1,
			},
		],
		{
			activity: "contract",
			feed: false,
			origin: "reward",
			ref: { id: contractId, type: "Contract" },
		},
		session
	);
	const copyId = ids?.[0];
	if (!copyId) {
		return false;
	}
	// The unique _id stops a racing second grant: its transaction aborts.
	await grants.insertOne(
		{ _id: key, at: new Date(), contractId, copyId, itemId, userId },
		{ session }
	);
	return true;
}

/** Every player who finished `contractId` (a rewarded run). */
async function finishers(contractId: Id): Promise<Id[]> {
	const ids = await ContractRunModel.distinct("userId", {
		contractId,
		status: "rewarded",
		userId: { $ne: null },
	});
	return ids as Id[];
}

/**
 * Moves every ladder contract that pays the first ladder's rewards (or the
 * raised rank pay without a rank name tag) to its own rows: the rank's pay,
 * its title and its name tag; one transaction per contract. A contract staff
 * changed is left alone and reported. Then every past finisher of a contract
 * that pays its trophies gets the ones they lack, one transaction per player
 * and contract, each recorded for the undo. Runs once: a marker in
 * `data_migrations` after a full run; a run that lacks an item changes
 * nothing and leaves no marker. Null: the marker says it is done.
 */
export async function addContractTrophiesOnce(): Promise<ContractTrophiesReport | null> {
	const markers = mongoose.connection.collection<{
		_id: string;
		at: Date;
		given: number;
	}>("data_migrations");
	if (await markers.findOne({ _id: CONTRACT_TROPHIES_MIGRATION_ID })) {
		return null;
	}
	const [items, tags, trophies] = await Promise.all([
		rankRewardItems(),
		ensureRankNameTags(),
		ensureContractTrophies(),
	]);
	const report: ContractTrophiesReport = {
		edited: [],
		given: 0,
		lacking: [],
		missing: [],
		moved: [],
	};
	const lacking = new Set(
		RANK_CONTRACTS.flatMap((s) => contractRewardRows(s, items, trophies))
			.filter((r) => !r.itemId)
			.map((r) => r.label)
	);
	if (lacking.size > 0) {
		report.lacking = [...lacking];
		return report;
	}
	for (const seed of RANK_CONTRACTS) {
		// biome-ignore lint/performance/noAwaitInLoops: 12 contracts, one transaction each
		const contractId = await seedContractId(seed.name, seed.tier);
		if (!contractId) {
			report.missing.push(seed.name);
			continue;
		}
		const before = [
			rankRewardRows(firstLadderPay(seed.tier), items, tags),
			rankRewardRows(seed.rewards, items, tags),
		];
		const next = contractRewardRows(seed, items, trophies);
		const moved = await withTransaction(async (session) => {
			const rows = await GameContractRewardModel.find(
				{ contractId },
				{ itemId: 1, quantity: 1 },
				{ session }
			).lean();
			if (sameRows(rows, next)) {
				return true;
			}
			if (!before.some((b) => sameRows(rows, b))) {
				return false;
			}
			await GameContractRewardModel.deleteMany({ contractId }, { session });
			await GameContractRewardModel.insertMany(
				next.map((r) => ({
					contractId,
					itemId: r.itemId,
					quantity: r.quantity,
				})),
				{ session }
			);
			return true;
		});
		if (!moved) {
			report.edited.push(seed.name);
			continue;
		}
		report.moved.push(seed.name);
		const own = trophies.get(seed.name) as TrophyIds;
		for (const userId of await finishers(contractId)) {
			for (const itemId of [own.title, own.nameTag]) {
				// biome-ignore lint/performance/noAwaitInLoops: one transaction per copy, few finishers
				const gave = await withTransaction((session) =>
					giveOnce(userId, itemId, contractId, session)
				);
				report.given += gave ? 1 : 0;
			}
		}
	}
	await markers.updateOne(
		{ _id: CONTRACT_TROPHIES_MIGRATION_ID },
		{ $setOnInsert: { at: new Date(), given: report.given } },
		{ upsert: true }
	);
	return report;
}

/**
 * Undo of `addContractTrophiesOnce`: takes back every copy it gave (a copy
 * the player no longer owns is skipped), puts each moved contract back to
 * the first ladder's pay and drops the marker. Run by hand (bun script).
 */
export async function removeContractTrophies(): Promise<{
	contracts: number;
	taken: number;
}> {
	const grants = await grantsCollection().find({}).toArray();
	let taken = 0;
	for (const g of grants) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction per copy
		taken += await withTransaction(async (session) => {
			const removed = await endCopies(
				g.userId,
				[g.copyId],
				{
					event: "revoked",
					ref: { id: g.contractId, type: "Contract" },
					via: "deleted",
				},
				session
			);
			await grantsCollection().deleteOne({ _id: g._id }, { session });
			return removed.length;
		});
	}
	const [items, tags, trophies] = await Promise.all([
		rankRewardItems(),
		ensureRankNameTags(),
		ensureContractTrophies(),
	]);
	let contracts = 0;
	for (const seed of RANK_CONTRACTS) {
		// biome-ignore lint/performance/noAwaitInLoops: 12 contracts, one transaction each
		const contractId = await seedContractId(seed.name, seed.tier);
		if (!contractId) {
			continue;
		}
		const now = contractRewardRows(seed, items, trophies);
		const back = rankRewardRows(firstLadderPay(seed.tier), items, tags);
		contracts += await withTransaction(async (session) => {
			const rows = await GameContractRewardModel.find(
				{ contractId },
				{ itemId: 1, quantity: 1 },
				{ session }
			).lean();
			if (!sameRows(rows, now)) {
				return 0;
			}
			await GameContractRewardModel.deleteMany({ contractId }, { session });
			await GameContractRewardModel.insertMany(
				back.map((r) => ({
					contractId,
					itemId: r.itemId,
					quantity: r.quantity,
				})),
				{ session }
			);
			return 1;
		});
	}
	await mongoose.connection
		.collection<{ _id: string }>("data_migrations")
		.deleteOne({ _id: CONTRACT_TROPHIES_MIGRATION_ID });
	return { contracts, taken };
}
