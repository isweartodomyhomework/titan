// One-time backfill of the drops feed's gift rows (#1061): shop gifts,
// Secret Santa and birthday deliveries, giveaway prizes and staff grants
// given before the item gateway wrote them to the feed. The item history
// records each one, so the row is read off it with the gateway's own rules
// (./item-origin.ts). Only the feed's 90 day window is read: older rows
// would expire at once.
//
// Gifts from the first live gift row on are the gateway's: that row's time
// is the cutoff, kept in `data_migrations` so a resumed run uses the same
// one. A row's `_id` comes from its history entry (time, serial, seq), so a
// re-run never writes a row twice, and a marker makes the finished backfill
// a single read.
import { isNotableDrop, qualityRankOf } from "@hype/contracts/item-history";
import {
	ITEM_DROP_TTL_SECONDS,
	ItemDropModel,
	ItemHistoryModel,
	mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { qualitiesOf } from "./item-drops";
import {
	GIVEAWAY_REF_TYPE,
	type OriginHistoryEntry,
	originFromHistory,
	type StoredItemOrigin,
} from "./item-origin";

type ObjectId = mongoose.Types.ObjectId;

export const GIFT_DROPS_BACKFILL_ID = "gift-drops-feed-1061";
const CUTOFF_ID = `${GIFT_DROPS_BACKFILL_ID}-cutoff`;

/** Titles are kept off the feed (#945), staff-granted ones too. */
const TITLE_GRANT_REF = "TitleGrant";

const HISTORY_FIELDS = {
	actorId: 1,
	at: 1,
	event: 1,
	fromUserId: 1,
	holderId: 1,
	itemId: 1,
	offFeed: 1,
	origin: 1,
	quantity: 1,
	seq: 1,
	serial: 1,
	toUserId: 1,
	via: 1,
} as const;

/** An item history entry as the backfill reads it. */
export interface GiftHistoryEntry extends OriginHistoryEntry {
	_id: ObjectId;
	holderId?: ObjectId | null;
	itemId: ObjectId;
	/** A private gift (#1061): never on the feed. */
	offFeed?: boolean | null;
	quantity?: number | null;
	serial: number;
	toUserId?: ObjectId | null;
}

/** A feed row the backfill writes. */
export interface GiftDropDoc {
	_id: ObjectId;
	createdAt: Date;
	gift: StoredItemOrigin;
	how: "gift";
	itemId: ObjectId;
	notable: boolean;
	quality: string;
	qualityRank: number;
	quantity: number;
	serial?: number;
	userId: ObjectId;
}

const hex = (value: number, digits: number): string =>
	(value % 16 ** digits).toString(16).padStart(digits, "0");

/** The feed row id of one history entry: its time, then serial and seq. */
export function giftDropId(entry: {
	at: Date;
	serial: number;
	seq: number;
}): ObjectId {
	const seconds = Math.floor(entry.at.getTime() / 1000);
	return new mongoose.Types.ObjectId(
		`${hex(seconds, 8)}${hex(entry.serial, 10)}${hex(entry.seq, 6)}`
	);
}

/**
 * The feed row of each entry that gave a copy (pure: the planner). The
 * recipient is the copy's holder after a grant and the receiver of a
 * delivery or a giveaway prize. A private gift (`offFeed`) gets no row (#1061).
 */
export function planGiftDrops(
	entries: readonly GiftHistoryEntry[],
	qualityOf: (itemId: ObjectId) => string
): GiftDropDoc[] {
	return entries.flatMap((entry) => {
		if (entry.offFeed) {
			return [];
		}
		const gift = originFromHistory([entry]);
		const userId = entry.event === "created" ? entry.holderId : entry.toUserId;
		if (!(gift && userId)) {
			return [];
		}
		const quality = qualityOf(entry.itemId);
		const quantity = Math.max(1, entry.quantity ?? 1);
		return [
			{
				_id: giftDropId(entry),
				createdAt: entry.at,
				gift,
				how: "gift" as const,
				itemId: entry.itemId,
				notable: isNotableDrop("gift", quality),
				quality,
				qualityRank: qualityRankOf(quality),
				quantity,
				...(quantity === 1 ? { serial: entry.serial } : {}),
				userId,
			},
		];
	});
}

interface MigrationMarker {
	_id: string;
	at: Date;
	changed: number;
}

const markers = () =>
	mongoose.connection.collection<MigrationMarker>("data_migrations");

/** The time of the first gift row the gateway wrote (now when none yet). */
async function cutoffOf(now: Date): Promise<Date> {
	const saved = await markers().findOne({ _id: CUTOFF_ID });
	if (saved) {
		return saved.at;
	}
	const first = await ItemDropModel.findOne(
		{ how: "gift", notable: true },
		{ gift: 1 }
	)
		.sort({ _id: 1 })
		.lean<{ gift?: { at?: Date | null } | null } | null>();
	await markers().updateOne(
		{ _id: CUTOFF_ID },
		{ $setOnInsert: { at: first?.gift?.at ?? now, changed: 0 } },
		{ upsert: true }
	);
	return (await markers().findOne({ _id: CUTOFF_ID }))?.at ?? now;
}

export interface GiftDropsBackfillResult {
	/** History entries of gifts, giveaway prizes and staff grants read. */
	entries: number;
	/** Feed rows written. */
	written: number;
}

/**
 * Write the feed rows of the last 90 days' gifts given before the gateway
 * wrote them. Null when the marker says it already ran. A run cut short
 * (`signal`) writes no marker; the next one goes on, skipping what it wrote.
 */
export async function backfillGiftDrops({
	batchSize = 500,
	now = new Date(),
	signal,
}: {
	batchSize?: number;
	now?: Date;
	signal?: AbortSignal;
} = {}): Promise<GiftDropsBackfillResult | null> {
	if (await markers().findOne({ _id: GIFT_DROPS_BACKFILL_ID })) {
		return null;
	}
	const cutoff = await cutoffOf(now);
	const since = new Date(now.getTime() - ITEM_DROP_TTL_SECONDS * 1000);
	// History entries that can give a copy an origin (see originFromHistory).
	const filter: Record<string, unknown> = {
		$or: [
			{ event: "created", origin: { $in: ["gift", "staff"] } },
			{ event: "traded", via: { $in: ["secretsanta", "birthdaygift"] } },
			{ event: "won", via: GIVEAWAY_REF_TYPE.toLowerCase() },
		],
		at: { $gte: since, $lt: cutoff },
		offFeed: { $ne: true },
		refType: { $ne: TITLE_GRANT_REF },
	};
	const result: GiftDropsBackfillResult = { entries: 0, written: 0 };
	let after: ObjectId | null = null;
	let page: GiftHistoryEntry[] = [];
	do {
		if (signal?.aborted) {
			return result;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one batch at a time keeps the backfill light
		page = await ItemHistoryModel.find(
			after ? { ...filter, _id: { $gt: after } } : filter,
			HISTORY_FIELDS
		)
			.sort({ _id: 1 })
			.limit(batchSize)
			.lean<GiftHistoryEntry[]>();
		after = page.at(-1)?._id ?? after;
		result.entries += page.length;
		const qualityOf = await qualitiesOf(page.map((entry) => entry.itemId));
		const planned = planGiftDrops(page, qualityOf);
		const existing = new Set(
			(
				await ItemDropModel.find(
					{ _id: { $in: planned.map((doc) => doc._id) } },
					{ _id: 1 }
				).lean<{ _id: ObjectId }[]>()
			).map((doc) => String(doc._id))
		);
		const fresh = planned.filter((doc) => !existing.has(String(doc._id)));
		if (fresh.length > 0) {
			// `createdAt` is the gift's time: the feed's order and its expiry.
			await ItemDropModel.insertMany(fresh, { ordered: false });
			result.written += fresh.length;
		}
	} while (page.length === batchSize);
	await markers()
		.insertOne({
			_id: GIFT_DROPS_BACKFILL_ID,
			at: new Date(),
			changed: result.written,
		})
		.catch((error: unknown) => {
			// Another run finished first: same result.
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		});
	return result;
}
