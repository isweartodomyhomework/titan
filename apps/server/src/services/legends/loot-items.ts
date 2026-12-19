// Legend loot (#863): turn a rolled drop into a catalogue item and a drop
// into what chat and the site show (plain name, rarity colour). Items come
// from the same pools as the other random drops: droppable, not retired, no
// gifts, EXP packs, cheat codes or fragments. The pick uses the roll's seeded
// generator, so a stored seed names the same item again.

import {
	type ItemQuality,
	normalizeQuality,
	QUALITY_RGB,
	qualityHex,
} from "@hype/contracts/items";
import type {
	LegendLootDrop,
	LegendLootKind,
} from "@hype/contracts/legends-loot";
import { cleanItemName, type mongoose, StoreItemModel } from "@hype/db";

import { series3CardId } from "../inventory/card-series";
import { DROP_EXCLUDED_FUNCTION_RE } from "../inventory/catalog";
import { droppableFilter } from "../inventory/variants";
import {
	type CrateQuality,
	LOOT_CRATES,
	type Rng,
	type RolledDrop,
} from "./loot-roll";

type Id = mongoose.Types.ObjectId;

/** Item types that are never a "titan item" drop (they have their own rows or never drop). */
const NOT_ITEMS = [
	"Battle Pass",
	"Chemistry Set",
	"Chest",
	"Display",
	"Event Coin",
	"Trading Card",
];

/** A drop as stored on the loot row. */
export interface LootDrop {
	amount: number | null;
	/** The granted copy (a string when the reward kernel granted it). */
	inventoryId: Id | string | null;
	itemId: Id | null;
	kind: LegendLootKind;
	name: string;
	quality: string | null;
}

/** Credits when an item pool is empty: a little more for a rarer row. */
const FALLBACK_CENTS = 250;

const base = (): Record<string, unknown> => ({
	...droppableFilter(),
	function: { $not: DROP_EXCLUDED_FUNCTION_RE },
	retiredAt: null,
});

function filterOf(drop: RolledDrop): Record<string, unknown> | null {
	if (drop.kind === "card") {
		return { ...base(), type: "Trading Card" };
	}
	if (drop.kind === "crate") {
		const legacyId = LOOT_CRATES[drop.quality as CrateQuality];
		return legacyId ? { legacyId } : null;
	}
	if (drop.kind === "item") {
		return {
			...base(),
			price: { $gt: 0 },
			quality: drop.quality,
			type: { $nin: NOT_ITEMS },
		};
	}
	return null;
}

/**
 * A legend's card drop is that legend's own Series 3 card (#903). Null for
 * other drops; resolveDrop falls back to any card while the set is not in the
 * catalogue yet. Same single seeded pick, so stored seeds still replay.
 */
export function ownCardFilter(
	drop: RolledDrop
): Record<string, unknown> | null {
	if (drop.kind !== "card" || !drop.slot || drop.slot < 1 || drop.slot > 7) {
		return null;
	}
	return {
		...base(),
		legacyId: series3CardId(drop.slot),
		type: "Trading Card",
	};
}

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** Name of a currency drop ("2.50 credits", "45 gems"). */
export const currencyName = (kind: "credits" | "gems", amount: number) =>
	kind === "credits" ? `${dollars(amount)} credits` : `${amount} gems`;

/**
 * The catalogue item of an item, card or crate drop (one pick by the seeded
 * generator), or the drop as is for currency. An empty pool pays credits.
 */
export async function resolveDrop(
	drop: RolledDrop,
	rng: Rng,
	session: mongoose.ClientSession | null
): Promise<LootDrop> {
	const own = ownCardFilter(drop);
	const filter =
		own && (await StoreItemModel.countDocuments(own).session(session)) > 0
			? own
			: filterOf(drop);
	if (!filter) {
		const kind = drop.kind === "gems" ? "gems" : "credits";
		const amount = drop.amount ?? FALLBACK_CENTS;
		return {
			amount,
			inventoryId: null,
			itemId: null,
			kind,
			name: currencyName(kind, amount),
			quality: null,
		};
	}
	const count = await StoreItemModel.countDocuments(filter).session(session);
	const item =
		count > 0
			? await StoreItemModel.findOne(filter)
					.select({ name: 1, quality: 1 })
					.session(session)
					.sort({ _id: 1 })
					.skip(Math.floor(rng() * count))
					.lean<{ _id: Id; name: string; quality?: string }>()
			: null;
	if (!item) {
		const amount = FALLBACK_CENTS * (drop.tier + 1);
		return {
			amount,
			inventoryId: null,
			itemId: null,
			kind: "credits",
			name: currencyName("credits", amount),
			quality: null,
		};
	}
	return {
		amount: null,
		inventoryId: null,
		itemId: item._id,
		kind: drop.kind,
		name: cleanItemName(item.name),
		quality: item.quality ?? "Common",
	};
}

/** Currency colours: credits gold, gems cyan (the wallet's colours). */
const CURRENCY_QUALITY: Record<"credits" | "gems", ItemQuality> = {
	credits: "Legendary",
	gems: "Lost",
};

/** What chat and the site show for a stored drop. */
export function dropView(drop: {
	amount?: number | null;
	itemId?: Id | string | null;
	kind: string;
	name: string;
	quality?: string | null;
}): LegendLootDrop {
	const kind = (
		["credits", "gems", "card", "crate", "item"].includes(drop.kind)
			? drop.kind
			: "item"
	) as LegendLootKind;
	const currency = kind === "credits" || kind === "gems";
	const quality: ItemQuality = currency
		? CURRENCY_QUALITY[kind]
		: (normalizeQuality(drop.quality) ?? "Common");
	let amount = drop.amount ?? null;
	if (amount !== null && kind === "credits") {
		// Stored in cents, shown in dollars like every wallet amount.
		amount /= 100;
	}
	return {
		amount,
		color: QUALITY_RGB[quality],
		hex: qualityHex(quality),
		itemId: drop.itemId ? String(drop.itemId) : null,
		kind,
		name: drop.name,
		quality: currency ? null : quality,
	};
}
