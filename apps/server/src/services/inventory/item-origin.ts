// The gift origin of a copy (#1053): which giving brought it to its owner.
// Pure rules, no database: the item gateway calls them when a copy is
// created, unwrapped from a parcel, handed over by a gift trade (#1351) or
// won in a giveaway, and the backfill
// (./item-origin-backfill.ts) reads the same rules off the item history, so
// both agree. The origin is then carried with the copy (ITEM_COPY_FIELDS).
import {
	ITEM_GIFT_VIAS,
	type ItemGiftKind,
	type ItemGiftVia,
} from "@hype/contracts/item-origin";
import { mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;
type Id = string | ObjectId;

/** `InventoryItem.origin` as stored. */
export interface StoredItemOrigin {
	at: Date;
	giverId?: ObjectId;
	kind: ItemGiftKind;
	via?: ItemGiftVia;
}

const oid = (id: Id): ObjectId => new mongoose.Types.ObjectId(String(id));

const make = (
	kind: ItemGiftKind,
	via: ItemGiftVia,
	giverId: Id | null | undefined,
	at: Date
): StoredItemOrigin => ({
	at,
	...(giverId ? { giverId: oid(giverId) } : {}),
	kind,
	via,
});

const GIFT_VIAS = new Set<string>(ITEM_GIFT_VIAS);

/** A stored `via` when it names a way of giving, else null. */
const giftViaOf = (via: string | null | undefined): ItemGiftVia | null =>
	via && GIFT_VIAS.has(via) ? (via as ItemGiftVia) : null;

/**
 * A new copy's origin from the cause that created it: a gift (the giver is
 * the actor: a shop gift unless `giftVia` names another way, #1106) or a
 * staff grant. Null for drops, purchases, rewards…
 */
export function originOfCause(
	cause: { actorId?: Id; giftVia?: string | null; origin: string },
	at: Date
): StoredItemOrigin | null {
	if (cause.origin === "gift") {
		return make("gift", giftViaOf(cause.giftVia) ?? "shop", cause.actorId, at);
	}
	if (cause.origin === "staff") {
		return make("staff-grant", "staff", cause.actorId, at);
	}
	return null;
}

/** Gift parcels by their ref type (ItemRef.type). */
const PARCEL_VIAS: Record<string, ItemGiftVia> = {
	BirthdayGift: "birthday",
	Giftapult: "giftapult",
	GiftWrap: "gift_wrap",
	SecretSantaParcel: "secret-santa",
};

/**
 * The origin of a copy delivered from a gift parcel (Secret Santa, a
 * birthday gift) to someone other than the giver. Null for other parcels.
 */
export function originOfParcel(
	refType: string,
	giverId: Id,
	at: Date
): StoredItemOrigin | null {
	const via = PARCEL_VIAS[refType];
	return via ? make("gift", via, giverId, at) : null;
}

/** The hold ref type of a user giveaway (services/casino/giveaway.ts). */
export const GIVEAWAY_REF_TYPE = "Giveaway";

/** The history `via` of a trade offer sent as a gift (#1351). */
export const TRADE_GIFT_VIA = "trade-gift";

/** The origin of a copy a trade offer sent as a gift hands over (#1351). */
export const originOfTradeGift = (giverId: Id, at: Date): StoredItemOrigin =>
	make("gift", "trade", giverId, at);

/** The origin of a copy a giveaway hands to its winner (`hostId` put it up). */
export function originOfHold(
	refType: string,
	hostId: Id,
	at: Date
): StoredItemOrigin | null {
	return refType === GIVEAWAY_REF_TYPE
		? make("giveaway", "giveaway", hostId, at)
		: null;
}

/** An item history entry as the backfill reads it. */
export interface OriginHistoryEntry {
	actorId?: Id | null;
	at: Date;
	event: string;
	fromUserId?: Id | null;
	origin?: string | null;
	seq: number;
	toUserId?: Id | null;
	via?: string | null;
}

/** History `via` of parcel deliveries (lower-cased ref types). */
const HISTORY_PARCEL_VIAS: Record<string, ItemGiftVia> = {
	birthdaygift: "birthday",
	giftapult: "giftapult",
	giftwrap: "gift_wrap",
	secretsanta: "secret-santa",
	[TRADE_GIFT_VIA]: "trade",
};

/** The origin one history entry gives a copy, or null. */
function originOfEntry(entry: OriginHistoryEntry): StoredItemOrigin | null {
	if (entry.event === "created" && entry.origin) {
		return originOfCause(
			{
				actorId: entry.actorId ?? undefined,
				giftVia: entry.via,
				origin: entry.origin,
			},
			entry.at
		);
	}
	if (entry.event === "traded" && entry.via && entry.fromUserId) {
		const via = HISTORY_PARCEL_VIAS[entry.via];
		return via ? make("gift", via, entry.fromUserId, entry.at) : null;
	}
	if (
		entry.event === "won" &&
		entry.via === GIVEAWAY_REF_TYPE.toLowerCase() &&
		entry.fromUserId
	) {
		return make("giveaway", "giveaway", entry.fromUserId, entry.at);
	}
	return null;
}

/**
 * The origin the gateway would have written, read off one copy's history:
 * the latest gift, giveaway prize or staff grant (later moves carry it).
 * Null when the copy was never given.
 */
export function originFromHistory(
	entries: readonly OriginHistoryEntry[]
): StoredItemOrigin | null {
	let found: StoredItemOrigin | null = null;
	let foundSeq = Number.NEGATIVE_INFINITY;
	for (const entry of entries) {
		const origin = originOfEntry(entry);
		if (origin && entry.seq > foundSeq) {
			found = origin;
			foundSeq = entry.seq;
		}
	}
	return found;
}
