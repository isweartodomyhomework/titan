// Gift Wrap (#1351) in trade views: a wrapped copy is shown as the present to
// everyone but the player who wrapped it, like the inventory tile and inspect
// view (apps/web/src/components/items/present.ts). The item inside (name,
// picture, serial) does not leave the server for them.
import { PRESENT_IMAGE, PRESENT_NAME } from "@hype/contracts/gift-wrap";
import type { MarketItem } from "@hype/contracts/market";
import { InventoryItemModel } from "@hype/db";

import type { Id } from "./common";

/** The present as a market item view. */
export const PRESENT_ITEM: MarketItem = {
	description: "A wrapped present. Unwrap it to see what is inside.",
	effect: null,
	id: "",
	image: PRESENT_IMAGE,
	legacyId: null,
	name: PRESENT_NAME,
	price: 0,
	quality: "Uncommon",
	type: "Present",
};

/** True when `viewerId` must see this copy as a present. */
export const hidesFrom = (
	wrap: { by?: unknown } | null | undefined,
	viewerId: Id | null
): boolean =>
	Boolean(wrap) && (viewerId === null || String(wrap?.by) !== String(viewerId));

/** The copies of `ids` that are presents `viewerId` did not wrap. */
export async function hiddenPresents(
	ids: readonly Id[],
	viewerId: Id | null
): Promise<Set<string>> {
	if (ids.length === 0) {
		return new Set();
	}
	const rows = await InventoryItemModel.find(
		{ _id: { $in: ids }, wrap: { $ne: null } },
		{ wrap: 1 }
	).lean();
	return new Set(
		rows.filter((r) => hidesFrom(r.wrap, viewerId)).map((r) => String(r._id))
	);
}
