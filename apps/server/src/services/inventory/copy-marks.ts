// What the inventory list and the inspect view show on one copy besides its
// definition: its gift origin ("Gifted by <player>", ./item-gifts.ts) and,
// for a Gift Wrap present (#1351), who wrapped it. Read side only; wrapping
// and unwrapping are in ./gift-wrap.ts.
import {
	GIFT_WRAP_FUNCTION,
	type ItemWrapView,
} from "@hype/contracts/gift-wrap";
import type { ItemGiftView } from "@hype/contracts/item-origin";
import type { mongoose } from "@hype/db";

import type { HistoryViewer } from "./history-players";
import { giftViews, type OriginRead } from "./item-gifts";

type Id = string | mongoose.Types.ObjectId;

/** `InventoryItem.wrap` as read back. */
export interface WrapRead {
	at: Date | string;
	by: Id;
}

/** The per-copy fields a mark is read from. */
export interface MarkRead {
	origin?: OriginRead | null;
	wrap?: WrapRead | null;
}

/**
 * The API view of each copy's wrap, in order (null where it is no present).
 * The wrapper is named like a gift giver (./item-gifts.ts): hidden when their
 * profile or inventory is private. `self` is true only for the player who
 * wrapped it: everyone else, the owner's visitors too, sees the present.
 */
export async function wrapViews(
	rows: readonly Pick<MarkRead, "wrap">[],
	viewer: HistoryViewer | null
): Promise<(ItemWrapView | null)[]> {
	if (!rows.some((r) => r.wrap)) {
		return rows.map(() => null);
	}
	const givers = await giftViews(
		rows.map((r) =>
			r.wrap
				? { at: r.wrap.at, giverId: String(r.wrap.by), kind: "gift" }
				: null
		),
		viewer
	);
	return rows.map((r, i) =>
		r.wrap
			? {
					at: new Date(r.wrap.at).toISOString(),
					by: givers[i]?.giver ?? null,
					self: viewer !== null && String(r.wrap.by) === String(viewer.id),
				}
			: null
	);
}

/** Gift origin and Gift Wrap of each copy, in order, as `viewer` sees them. */
export async function copyMarks(
	rows: readonly MarkRead[],
	viewer: HistoryViewer | null
): Promise<{ gift: ItemGiftView | null; wrap: ItemWrapView | null }[]> {
	const [gifts, wraps] = await Promise.all([
		giftViews(
			rows.map((r) => r.origin),
			viewer
		),
		wrapViews(rows, viewer),
	]);
	return rows.map((_, i) => ({
		gift: gifts[i] ?? null,
		wrap: wraps[i] ?? null,
	}));
}

/**
 * The Gift Wrap is used from the item it wraps (the inspect view's Wrap
 * button), not on its own: its inspect view has no main button.
 */
export const isGiftWrap = (view: { function: string }): boolean =>
	view.function === GIFT_WRAP_FUNCTION;
