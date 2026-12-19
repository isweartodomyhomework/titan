// What may go into a gift, and what an item is worth for the minimum.
//
// Ownership is the rule trade offers use (services/market/trades.ts): the
// catalogue flags isTradable / isGiftable are not enforced anywhere on the
// site (authz/targeted.test.ts pins that), so they are not used here either.
// On top of ownership a gift refuses favourites (like listings and the shop
// buy-back), currency stand-ins (SANTA_BLOCKED_FUNCTION_RE) and any item
// whose shop value is not above the event's minimum.
//
// The gift picker lists the WHOLE inventory (#937): a copy that cannot go
// is listed with its reason and shows greyed out, never silently missing.
import {
	CHEMISTRY_RULES,
	CHEMISTRY_SET_TYPE,
} from "@hype/contracts/chemistry-rules";
import { isCraftedQuality } from "@hype/contracts/items";
import type {
	SantaGiftableItem,
	SantaGiftableList,
} from "@hype/contracts/secret-santa";
import { InventoryItemModel, StoreItemModel } from "@hype/db";

import { cleanItemName } from "../commerce/items";
import { dollars } from "../market/common";

import {
	type Id,
	type ObjectId,
	type ParcelItemDoc,
	SANTA_BLOCKED_FUNCTION_RE,
	type Session,
} from "./common";

export interface GiftDef {
	_id: ObjectId;
	function?: string | null;
	image?: string | null;
	name: string;
	/** Base item when this is a rarity variant (Chemistry craft, Titanium). */
	parentId?: ObjectId | null;
	price?: number | null;
	quality?: string | null;
	type?: string | null;
}

const DEF_FIELDS = {
	function: 1,
	image: 1,
	name: 1,
	parentId: 1,
	price: 1,
	quality: 1,
	type: 1,
} as const;

/** Gift cards, Titan+ passes, EXP packs, refund tickets: never giftable. */
export const isCurrencyLike = (def: Pick<GiftDef, "function">): boolean =>
	SANTA_BLOCKED_FUNCTION_RE.test(def.function ?? "");

const opts = (session?: Session | null) => (session ? { session } : {});

/** Cheapest shop price of each name among non-Titanium items. */
async function pricesByName(
	names: string[],
	session?: Session | null
): Promise<Map<string, number>> {
	const out = new Map<string, number>();
	if (names.length === 0) {
		return out;
	}
	const bases = await StoreItemModel.find(
		{
			name: { $in: [...new Set(names)] },
			price: { $gt: 0 },
			quality: { $ne: "Titanium" },
		},
		{ name: 1, price: 1 },
		opts(session)
	).lean<{ name: string; price: number }[]>();
	for (const base of bases) {
		const known = out.get(base.name);
		if (known === undefined || base.price < known) {
			out.set(base.name, base.price);
		}
	}
	return out;
}

/** Shop price of each base item a `parentId` points at. */
async function pricesById(
	ids: ObjectId[],
	session?: Session | null
): Promise<Map<string, number>> {
	const out = new Map<string, number>();
	if (ids.length === 0) {
		return out;
	}
	const bases = await StoreItemModel.find(
		{ _id: { $in: ids } },
		{ price: 1 },
		opts(session)
	).lean<{ _id: ObjectId; price?: number | null }[]>();
	for (const base of bases) {
		out.set(String(base._id), Math.max(0, Math.round(base.price ?? 0)));
	}
	return out;
}

/**
 * Shop value per definition, in cents: the list price (a sale does not make
 * an item worth less as a gift). Rarity variants are created with price 0;
 * like the market's listing cap (market/price-cap.ts `referencePrice`) they
 * take their base item's price (`parentId`; unlinked legacy Titanium the
 * cheapest shop price of the same name), and unopened Chemistry Sets the
 * rule table's reference price. 0 when none of these applies.
 */
export async function giftValues(
	defs: GiftDef[],
	session?: Session | null
): Promise<Map<string, number>> {
	const unpriced = defs.filter((d) => (d.price ?? 0) <= 0);
	const [byId, byName] = await Promise.all([
		pricesById(
			unpriced.flatMap((d) => (d.parentId ? [d.parentId] : [])),
			session
		),
		pricesByName(
			unpriced
				.filter((d) => !d.parentId && d.quality === "Titanium")
				.map((d) => d.name),
			session
		),
	]);
	const values = new Map<string, number>();
	for (const def of defs) {
		values.set(String(def._id), defValue(def, byId, byName));
	}
	return values;
}

function defValue(
	def: GiftDef,
	byId: Map<string, number>,
	byName: Map<string, number>
): number {
	const own = Math.max(0, Math.round(def.price ?? 0));
	if (own > 0) {
		return own;
	}
	if (def.type === CHEMISTRY_SET_TYPE) {
		return isCraftedQuality(def.quality)
			? CHEMISTRY_RULES.marketReferenceCents[def.quality]
			: 0;
	}
	if (def.parentId) {
		return byId.get(String(def.parentId)) ?? 0;
	}
	return def.quality === "Titanium" ? (byName.get(def.name) ?? 0) : 0;
}

export const loadGiftDefs = (
	ids: Id[],
	session?: Session | null
): Promise<GiftDef[]> =>
	StoreItemModel.find({ _id: { $in: ids } }, DEF_FIELDS, opts(session)).lean<
		GiftDef[]
	>();

export const toParcelItem = (
	item: Pick<ParcelItemDoc, "inventoryItemId" | "itemId" | "valueCents">,
	def: GiftDef | undefined
): SantaGiftableItem => ({
	id: String(item.inventoryItemId),
	image: def?.image ?? "",
	itemId: String(item.itemId),
	name: def ? cleanItemName(def.name) : "Unknown item",
	quality: def?.quality ?? "Common",
	type: def?.type ?? "Miscellaneous",
	valueCents: item.valueCents ?? 0,
});

/**
 * Why one copy cannot go into a gift, or null when it can. The same checks
 * as wrapping (parcels.ts `takeItems`), in words for the picker.
 */
export function giftRefusal(
	def: GiftDef | undefined,
	copy: { favourite?: boolean | null },
	valueCents: number,
	minCents: number
): string | null {
	if (!def) {
		return "This item is no longer in the catalogue.";
	}
	if (isCurrencyLike(def)) {
		return "Gift cards, Titan+ passes, EXP packs and refund tickets cannot be given.";
	}
	if (copy.favourite) {
		return "Favourited. Unfavourite it in your inventory to give it.";
	}
	if (valueCents <= minCents) {
		return valueCents > 0
			? `Worth ${dollars(valueCents)}. Each item must be worth more than ${dollars(minCents)}.`
			: `Has no shop value. Each item must be worth more than ${dollars(minCents)}.`;
	}
	return null;
}

interface CopyRow {
	_id: ObjectId;
	favourite?: boolean | null;
	itemId: ObjectId;
}

/**
 * Every copy in the viewer's inventory, newest first, each with its gift
 * value and the reason it cannot be given (null when it can). Copies held
 * elsewhere (a parcel, a listing, a game) are not inventory rows, so they
 * are not here.
 */
export async function listGiftable(
	userId: Id,
	minCents: number
): Promise<SantaGiftableList> {
	const rows = await InventoryItemModel.find(
		{ userId },
		{ favourite: 1, itemId: 1 }
	)
		.sort({ _id: -1 })
		.lean<CopyRow[]>();
	if (rows.length === 0) {
		return { items: [], total: 0 };
	}
	const defs = await loadGiftDefs([
		...new Map(rows.map((r) => [String(r.itemId), r.itemId])).values(),
	]);
	const defOf = new Map(defs.map((d) => [String(d._id), d]));
	const values = await giftValues(defs);
	const items = rows.map((row) => {
		const def = defOf.get(String(row.itemId));
		const valueCents = values.get(String(row.itemId)) ?? 0;
		return {
			...toParcelItem(
				{ inventoryItemId: row._id, itemId: row.itemId, valueCents },
				def
			),
			addedAt: row._id.getTimestamp().toISOString(),
			blocked: giftRefusal(def, row, valueCents, minCents),
		};
	});
	return { items, total: items.length };
}
