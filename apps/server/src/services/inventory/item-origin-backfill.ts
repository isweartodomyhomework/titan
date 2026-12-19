// One-time backfill of the gift origin (#1053) on copies given before the
// gateway wrote it: the item history already records every shop gift, staff
// grant, Secret Santa or birthday delivery and giveaway prize, so the origin
// is read off it with the gateway's own rules (./item-origin.ts) and set on
// the copy's inventory row, or on its open held row while a game holds it.
//
// Only rows without an origin are written, and nothing else on them (not
// even `updatedAt`), so a re-run changes nothing. A marker in
// `data_migrations` makes the finished backfill a single read.
import {
	BankItemModel,
	InventoryItemModel,
	ItemHistoryModel,
	mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import {
	GIVEAWAY_REF_TYPE,
	type OriginHistoryEntry,
	originFromHistory,
	type StoredItemOrigin,
} from "./item-origin";

export const ITEM_ORIGIN_BACKFILL_ID = "item-origin-gifts-1053";

const HISTORY_FIELDS = {
	actorId: 1,
	at: 1,
	event: 1,
	fromUserId: 1,
	origin: 1,
	seq: 1,
	serial: 1,
	toUserId: 1,
	via: 1,
} as const;

type SerialEntry = OriginHistoryEntry & { serial: number };

/** The origin of each serial whose history has a gift (pure: the planner). */
export function planItemOrigins(
	entries: readonly SerialEntry[]
): Map<number, StoredItemOrigin> {
	const bySerial = new Map<number, SerialEntry[]>();
	for (const entry of entries) {
		const list = bySerial.get(entry.serial);
		if (list) {
			list.push(entry);
		} else {
			bySerial.set(entry.serial, [entry]);
		}
	}
	const plan = new Map<number, StoredItemOrigin>();
	for (const [serial, list] of bySerial) {
		const origin = originFromHistory(list);
		if (origin) {
			plan.set(serial, origin);
		}
	}
	return plan;
}

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

export interface OriginBackfillResult {
	/** Open held rows that got an origin. */
	held: number;
	/** Inventory rows that got an origin. */
	inventory: number;
	/** Copies whose history has a gift, a giveaway prize or a staff grant. */
	serials: number;
}

/**
 * Set the origin on every copy given before the gateway wrote it. Null when
 * the marker says it already ran. A run cut short (`signal`) writes no
 * marker; the next one goes on where it stopped.
 */
export async function backfillItemOrigins({
	batchSize = 500,
	dryRun = false,
	signal,
}: {
	batchSize?: number;
	dryRun?: boolean;
	signal?: AbortSignal;
} = {}): Promise<OriginBackfillResult | null> {
	if (await markers().findOne({ _id: ITEM_ORIGIN_BACKFILL_ID })) {
		return null;
	}
	// History entries that can give a copy an origin (see originFromHistory).
	const found: unknown[] = await ItemHistoryModel.distinct("serial", {
		$or: [
			{ event: "created", origin: { $in: ["gift", "staff"] } },
			{ event: "traded", via: { $in: ["secretsanta", "birthdaygift"] } },
			{ event: "won", via: GIVEAWAY_REF_TYPE.toLowerCase() },
		],
	});
	const all = found.map(Number).filter(Number.isFinite);
	const result: OriginBackfillResult = {
		held: 0,
		inventory: 0,
		serials: all.length,
	};
	for (let i = 0; i < all.length; i += batchSize) {
		if (signal?.aborted) {
			return result;
		}
		const chunk = all.slice(i, i + batchSize);
		// biome-ignore lint/performance/noAwaitInLoops: one batch at a time keeps the backfill light
		const entries = await ItemHistoryModel.find(
			{ serial: { $in: chunk } },
			HISTORY_FIELDS
		).lean<SerialEntry[]>();
		const plan = [...planItemOrigins(entries)];
		if (dryRun) {
			// A dry run counts the copies it would mark.
			result.inventory += plan.length;
			continue;
		}
		if (plan.length === 0) {
			continue;
		}
		const inv = await InventoryItemModel.bulkWrite(
			plan.map(([serial, origin]) => ({
				updateOne: {
					filter: { origin: { $exists: false }, serial },
					// Not an edit of the copy: keep `updatedAt`.
					timestamps: false,
					update: { $set: { origin } },
				},
			})),
			{ ordered: false }
		);
		const held = await BankItemModel.bulkWrite(
			plan.map(([serial, origin]) => ({
				updateOne: {
					filter: {
						deleted: false,
						origin: { $exists: false },
						serial,
					},
					timestamps: false,
					update: { $set: { origin } },
				},
			})),
			{ ordered: false }
		);
		result.inventory += inv.modifiedCount;
		result.held += held.modifiedCount;
	}
	if (!dryRun) {
		await markers()
			.insertOne({
				_id: ITEM_ORIGIN_BACKFILL_ID,
				at: new Date(),
				changed: result.inventory + result.held,
			})
			.catch((error: unknown) => {
				// Another run finished first: same result.
				if (!isDuplicateKeyError(error)) {
					throw error;
				}
			});
	}
	return result;
}
