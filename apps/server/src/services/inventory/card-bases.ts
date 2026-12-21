// The base card each Series 5 SFM edition is made from (#904), as the set page
// sends it: the SFM card's tile links its base card's art.

import type { CardBaseView } from "@hype/contracts/inventory";
import { StoreItemModel } from "@hype/db";

import { CARD_DESIGNERS, SFM_BASE } from "./card-series";
import { type StoreItemLike, toItemDefView } from "./catalog";

/** The chip names the base card by its set and name: "Series 3: Jun". */
const TRADING_CARD = /^Trading Card /;

/** A card tile's full art: the same path with `_full.jpg`. */
export const fullCardImage = (image: string) =>
	image.replace(".png", "_full.jpg");

/** Who drew a card (#897), or null for in-house art and screenshots. */
export const cardDesigner = (legacyId: number | null | undefined) =>
	CARD_DESIGNERS.get(legacyId ?? 0) ?? null;

/** The base card of every SFM edition among `cards`, by the SFM card's legacy id. */
export async function cardBases(
	cards: { legacyId?: number | null }[]
): Promise<Map<number, CardBaseView>> {
	const pairs = cards.flatMap((card) => {
		const base = SFM_BASE.get(card.legacyId ?? 0);
		return base ? [[card.legacyId as number, base] as const] : [];
	});
	if (pairs.length === 0) {
		return new Map();
	}
	const docs = await StoreItemModel.find({
		legacyId: { $in: pairs.map(([, base]) => base) },
	}).lean();
	const byLegacy = new Map(docs.map((doc) => [doc.legacyId, doc]));
	const out = new Map<number, CardBaseView>();
	for (const [sfm, base] of pairs) {
		const doc = byLegacy.get(base);
		if (doc) {
			const view = toItemDefView(doc as StoreItemLike);
			out.set(sfm, {
				fullImage: fullCardImage(view.image),
				itemId: view.itemId,
				name: view.name.replace(TRADING_CARD, ""),
			});
		}
	}
	return out;
}
