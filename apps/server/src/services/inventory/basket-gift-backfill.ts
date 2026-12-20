// One-time backfill of Basket of Eggs and Stack of Chests gifts (#1106).
// Until the fix, the items a player handed out to everyone on the server with
// one of them were recorded as each recipient's own drop: no gift origin on
// the copy, a `drop` row in the drops feed, no credit toward Gift Giver. The
// found-items inbox kept who sent each one (method `gift`, `from.userId`), so
// for every such entry still kept (90 days) the backfill:
// - makes the copy's `created` history entry the giver's gift (origin
//   `gift`, the giver as actor and on `userIds`, how it was given as `via`),
// - sets the gift origin on the copy (inventory row or open held row) when
//   it has none,
// - turns its drops feed row into the `gift` row the gateway writes now.
//
// Every document is saved to `data_migration_backups` before it is changed,
// and `revertBasketGiftBackfill` puts each one back. Only entries that are not
// gifts yet are changed, so a re-run changes nothing; a marker in
// `data_migrations` makes the finished backfill a single read.
import { isNotableDrop, qualityRankOf } from "@hype/contracts/item-history";
import type { ItemGiftVia } from "@hype/contracts/item-origin";
import {
	BankItemModel,
	FoundEntryModel,
	InventoryItemModel,
	ItemDropModel,
	ItemHistoryModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { BASKET_OF_EGGS_IDS } from "@hype/game-contract";

import { originOfCause, type StoredItemOrigin } from "./item-origin";

type ObjectId = mongoose.Types.ObjectId;

export const BASKET_GIFT_BACKFILL_ID = "basket-gifts-1106";

/** The grant and its found entry are one transaction: seconds apart at most. */
const MATCH_WINDOW_MS = 5 * 60_000;

const EGG_LEGACY_IDS = new Set<number>(BASKET_OF_EGGS_IDS);

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

type BackupColl = "bank" | "drops" | "history" | "inventory";

/** A document as it was before the backfill changed it. */
interface Backup {
	_id: string;
	/** Field values before the change; null: the field was absent. */
	before: Record<string, unknown>;
	coll: BackupColl;
	docId: ObjectId;
	migration: string;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");
const backups = () =>
	mongoose.connection.collection<Backup>("data_migration_backups");

interface GiftFound {
	_id: ObjectId;
	createdAt: Date;
	from: { userId: ObjectId };
	ref: { id: string };
	userId: ObjectId;
}

interface CreatedEntry {
	_id: ObjectId;
	actorId?: ObjectId | null;
	at: Date;
	itemId: ObjectId;
	origin?: string | null;
	rowId?: ObjectId | null;
	serial: number;
	toUserId?: ObjectId | null;
	userIds?: ObjectId[];
	via?: string | null;
}

interface DropDoc {
	_id: ObjectId;
	activity?: string | null;
	gift?: unknown;
	how: string;
	notable?: boolean | null;
	quality?: string | null;
	qualityRank?: number | null;
	serial: number;
	serverId?: ObjectId | null;
	serverMap?: string | null;
	serverName?: string | null;
	userId: ObjectId;
}

/** One copy to turn into a gift. */
interface BasketGiftPlan {
	entry: CreatedEntry;
	giverId: ObjectId;
	origin: StoredItemOrigin;
}

export interface BasketGiftBackfillResult {
	/** Drops feed rows turned into gift rows. */
	drops: number;
	/** Found entries of gifts read. */
	found: number;
	/** Copies whose creation became the giver's gift. */
	gifts: number;
	/** Open held rows that got the gift origin. */
	held: number;
	/** Inventory rows that got the gift origin. */
	inventory: number;
}

const HISTORY_FIELDS = ["actorId", "origin", "userIds", "via"] as const;
const DROP_FIELDS = [
	"activity",
	"gift",
	"how",
	"notable",
	"qualityRank",
	"serverId",
	"serverMap",
	"serverName",
] as const;

/** `doc`'s values of `fields` (null where absent), for a backup. */
const pick = (
	doc: object,
	fields: readonly string[]
): Record<string, unknown> =>
	Object.fromEntries(
		fields.map((f) => [f, (doc as Record<string, unknown>)[f] ?? null])
	);

async function saveBackups(docs: Omit<Backup, "_id" | "migration">[]) {
	if (docs.length === 0) {
		return;
	}
	await backups()
		.insertMany(
			docs.map((doc) => ({
				...doc,
				_id: `${BASKET_GIFT_BACKFILL_ID}:${doc.coll}:${String(doc.docId)}`,
				migration: BASKET_GIFT_BACKFILL_ID,
			})),
			{ ordered: false }
		)
		.catch((error: unknown) => {
			// Saved by an earlier, interrupted run: the first copy is the original.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
}

/** How a gifted item was given, from the item: the eggs are the basket's. */
const viaOfLegacyId = (legacyId: number | null | undefined): ItemGiftVia =>
	typeof legacyId === "number" && EGG_LEGACY_IDS.has(legacyId)
		? "basket-of-eggs"
		: "stack-of-chests";

/**
 * The copies a page of gift entries points at whose creation is not a gift
 * yet: a game grant (a Basket of Eggs or Stack of Chests is the only game
 * grant sent by another player) created within minutes of the entry.
 */
async function planPage(page: readonly GiftFound[]): Promise<BasketGiftPlan[]> {
	const valid = page.filter(
		(f) =>
			mongoose.isValidObjectId(f.ref.id) &&
			String(f.from.userId) !== String(f.userId)
	);
	if (valid.length === 0) {
		return [];
	}
	const entries = await ItemHistoryModel.find({
		$or: valid.map((f) => ({
			at: {
				$gte: new Date(f.createdAt.getTime() - MATCH_WINDOW_MS),
				$lte: new Date(f.createdAt.getTime() + MATCH_WINDOW_MS),
			},
			userIds: f.userId,
		})),
		event: "created",
		origin: { $ne: "gift" },
		refType: "GameEvent",
		rowId: { $in: valid.map((f) => new mongoose.Types.ObjectId(f.ref.id)) },
	}).lean<CreatedEntry[]>();
	const byRow = new Map(entries.map((e) => [String(e.rowId), e]));
	const legacy = new Map(
		(
			await StoreItemModel.find(
				{ _id: { $in: [...new Set(entries.map((e) => String(e.itemId)))] } },
				{ legacyId: 1 }
			).lean<{ _id: ObjectId; legacyId?: number | null }[]>()
		).map((d) => [String(d._id), d.legacyId])
	);
	const plans: BasketGiftPlan[] = [];
	for (const f of valid) {
		const entry = byRow.get(f.ref.id);
		if (!entry || String(entry.toUserId) !== String(f.userId)) {
			continue;
		}
		const origin = originOfCause(
			{
				actorId: f.from.userId,
				giftVia: viaOfLegacyId(legacy.get(String(entry.itemId))),
				origin: "gift",
			},
			entry.at
		);
		if (origin) {
			plans.push({ entry, giverId: f.from.userId, origin });
		}
	}
	return plans;
}

/** The raw collection of each backed-up kind of document. */
const COLLECTIONS: Record<
	BackupColl,
	() => typeof ItemHistoryModel.collection
> = {
	bank: () => BankItemModel.collection,
	drops: () => ItemDropModel.collection,
	history: () => ItemHistoryModel.collection,
	inventory: () => InventoryItemModel.collection,
};

type CopyColl = "bank" | "inventory";

/** Copies of `serials` without an origin (open held rows only). */
const unmarked = (coll: CopyColl, serials: readonly number[]) =>
	COLLECTIONS[coll]()
		.find(
			{
				...(coll === "bank" ? { deleted: false } : {}),
				origin: { $exists: false },
				serial: { $in: [...serials] },
			},
			{ projection: { serial: 1 } }
		)
		.toArray() as Promise<{ _id: ObjectId; serial: number }[]>;

/** Set the gift origin on copies that have none; returns how many changed. */
async function markCopies(
	coll: CopyColl,
	rows: readonly { _id: ObjectId; serial: number }[],
	plan: ReadonlyMap<number, BasketGiftPlan>
): Promise<number> {
	if (rows.length === 0) {
		return 0;
	}
	// Raw writes: not an edit of the copy, so `updatedAt` stays.
	const res = await COLLECTIONS[coll]().bulkWrite(
		rows.map((row) => ({
			updateOne: {
				filter: { _id: row._id, origin: { $exists: false } },
				update: { $set: { origin: plan.get(row.serial)?.origin } },
			},
		})),
		{ ordered: false }
	);
	return res.modifiedCount;
}

/** Apply a page's plans; every changed document is backed up first. */
async function applyPlans(
	plans: readonly BasketGiftPlan[],
	result: BasketGiftBackfillResult
): Promise<void> {
	if (plans.length === 0) {
		return;
	}
	const plan = new Map(plans.map((p) => [p.entry.serial, p]));
	const serials = [...plan.keys()];
	const [inventory, held, feedRows] = await Promise.all([
		unmarked("inventory", serials),
		unmarked("bank", serials),
		ItemDropModel.find(
			{
				how: { $ne: "gift" },
				serial: { $in: serials },
				userId: { $in: plans.map((p) => p.entry.toUserId) },
			},
			Object.fromEntries(
				[...DROP_FIELDS, "quality", "serial", "userId"].map((f) => [f, 1])
			)
		).lean<DropDoc[]>(),
	]);
	// The recipient's own row of the grant (not a later find of the same copy).
	const drops = feedRows.filter(
		(d) => String(plan.get(d.serial)?.entry.toUserId) === String(d.userId)
	);
	const backup = (coll: BackupColl, docId: ObjectId, before: object) => ({
		before: before as Record<string, unknown>,
		coll,
		docId,
	});
	await saveBackups([
		...plans.map(({ entry }) =>
			backup("history", entry._id, pick(entry, HISTORY_FIELDS))
		),
		...inventory.map((row) => backup("inventory", row._id, { origin: null })),
		...held.map((row) => backup("bank", row._id, { origin: null })),
		...drops.map((d) => backup("drops", d._id, pick(d, DROP_FIELDS))),
	]);
	const history = await ItemHistoryModel.bulkWrite(
		plans.map(({ entry, giverId, origin }) => ({
			updateOne: {
				filter: { _id: entry._id, origin: { $ne: "gift" } },
				update: {
					$addToSet: { userIds: giverId },
					$set: { actorId: giverId, origin: "gift", via: origin.via },
				},
			},
		})),
		{ ordered: false }
	);
	result.gifts += history.modifiedCount;
	result.inventory += await markCopies("inventory", inventory, plan);
	result.held += await markCopies("bank", held, plan);
	if (drops.length > 0) {
		// The row the gateway writes for a gift: notable, no server or activity.
		const feed = await ItemDropModel.bulkWrite(
			drops.map((d) => ({
				updateOne: {
					filter: { _id: d._id, how: { $ne: "gift" } },
					update: {
						$set: {
							gift: plan.get(d.serial)?.origin,
							how: "gift",
							notable: isNotableDrop("gift", d.quality ?? "Common"),
							qualityRank: qualityRankOf(d.quality),
						},
						$unset: {
							activity: 1,
							serverId: 1,
							serverMap: 1,
							serverName: 1,
						},
					},
				},
			})),
			{ ordered: false }
		);
		result.drops += feed.modifiedCount;
	}
}

/**
 * Turn the kept Basket of Eggs and Stack of Chests grants to other players
 * into the giver's gifts. Null when the marker says it already ran. A run cut
 * short (`signal`) writes no marker; the next one goes on, skipping what it
 * changed.
 */
export async function backfillBasketGifts({
	batchSize = 500,
	signal,
}: {
	batchSize?: number;
	signal?: AbortSignal;
} = {}): Promise<BasketGiftBackfillResult | null> {
	if (await markers().findOne({ _id: BASKET_GIFT_BACKFILL_ID })) {
		return null;
	}
	const result: BasketGiftBackfillResult = {
		drops: 0,
		found: 0,
		gifts: 0,
		held: 0,
		inventory: 0,
	};
	const filter = {
		"from.userId": { $type: "objectId" },
		method: "gift",
		"ref.kind": "item",
	};
	let after: ObjectId | null = null;
	let page: GiftFound[] = [];
	do {
		if (signal?.aborted) {
			return result;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one batch at a time keeps the backfill light
		page = await FoundEntryModel.find(
			after ? { ...filter, _id: { $gt: after } } : filter,
			{ createdAt: 1, from: 1, ref: 1, userId: 1 }
		)
			.sort({ _id: 1 })
			.limit(batchSize)
			.lean<GiftFound[]>();
		after = page.at(-1)?._id ?? after;
		result.found += page.length;
		await applyPlans(await planPage(page), result);
	} while (page.length === batchSize);
	await markers()
		.insertOne({
			_id: BASKET_GIFT_BACKFILL_ID,
			at: new Date(),
			changed: result.gifts,
		})
		.catch((error: unknown) => {
			// Another run finished first: same result.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
	return result;
}

/** `before` as an update: fields that were absent are unset again. */
function restoreUpdate(before: Record<string, unknown>) {
	const $set: Record<string, unknown> = {};
	const $unset: Record<string, 1> = {};
	for (const [field, value] of Object.entries(before)) {
		if (value === null || value === undefined) {
			$unset[field] = 1;
		} else {
			$set[field] = value;
		}
	}
	return {
		...(Object.keys($set).length > 0 ? { $set } : {}),
		...(Object.keys($unset).length > 0 ? { $unset } : {}),
	};
}

/**
 * Undo the backfill: every backed-up document gets its earlier values back,
 * then the backups and the marker are removed. Returns the documents restored.
 */
export async function revertBasketGiftBackfill(): Promise<number> {
	const saved = await backups()
		.find({ migration: BASKET_GIFT_BACKFILL_ID })
		.toArray();
	let restored = 0;
	for (const coll of Object.keys(COLLECTIONS) as BackupColl[]) {
		const mine = saved.filter((b) => b.coll === coll);
		if (mine.length === 0) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: four collections, one write each
		const res = await COLLECTIONS[coll]().bulkWrite(
			mine.map((b) => ({
				updateOne: {
					filter: { _id: b.docId },
					update: restoreUpdate(b.before),
				},
			})),
			{ ordered: false }
		);
		restored += res.modifiedCount;
	}
	await backups().deleteMany({ migration: BASKET_GIFT_BACKFILL_ID });
	await markers().deleteOne({ _id: BASKET_GIFT_BACKFILL_ID });
	return restored;
}
