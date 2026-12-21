// The Gift Wrap shop item (#1351). It is used on the website, not in game
// (./gift-wrap.ts), so it does not wait for a game contract function like
// the released consumables do: the ensure-gift-wrap job adds it to the
// catalog with the API deploy that can wrap and unwrap.
import { GIFT_WRAP_FUNCTION } from "@hype/contracts/gift-wrap";

import { ensureReleasedItems, type ReleasedItemDef } from "./released-items";

/** Legacy id, clear of the released items (3990-4016) and sounds (4040+). */
export const GIFT_WRAP_ID = 4030;

/**
 * Gift Wrap: a Consumable like the other one-use tools of the shop
 * (Something Special for Someone Special). Priced below the Chat Megaphone
 * and Map Ballot: it carries an item, it does not do anything by itself.
 */
export const GIFT_WRAP: ReleasedItemDef = {
	description:
		"Wraps one tradable item you own into a present. Send or trade the present to another player; when they unwrap it, the item is theirs and shows that you gave it. Used from your inventory on the website: open the item and choose Wrap. Equipped, favourited and untradable items cannot be wrapped.",
	function: GIFT_WRAP_FUNCTION,
	image: "art/items/gift-wrap.webp",
	legacyId: GIFT_WRAP_ID,
	name: "Gift Wrap",
	price: 1999,
	quality: "Uncommon",
	type: "Consumable",
};

/** Adds the Gift Wrap to the catalog when it is missing (1 when added). */
export function ensureGiftWrapItem(): Promise<number> {
	return ensureReleasedItems([GIFT_WRAP]);
}
