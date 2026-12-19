// Shop items released after the legacy import that are not trading cards
// (those live in card-series.ts). Each item is written to the catalog by the
// ensure-released-items job, but only once the game can deliver it: a
// consumable waits until its function is in the game contract's
// CONSUMABLE_FUNCTIONS, which ships with the plugin that handles it. So the
// item goes on sale with the game deploy and never before.
import { StoreItemModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { CONSUMABLE_FUNCTIONS } from "@hype/game-contract";

export interface ReleasedItemDef {
	description: string;
	function: string;
	/** Titan's own picture, served from apps/web/public. */
	image: string;
	legacyId: number;
	name: string;
	/** Integer cents. */
	price: number;
	quality: "Common" | "Epic" | "Legendary" | "Mythic" | "Rare" | "Uncommon";
	type: "Consumable";
}

/** Legacy id of the Encore Ticket, well clear of the trading card ranges. */
export const ENCORE_TICKET_ID = 3990;

/**
 * Encore Ticket (#928): the user's Round End Music plays at the next round
 * end on the server. Priced with the Entry Ticket.
 */
export const ENCORE_TICKET: ReleasedItemDef = {
	description:
		"Your Round End Music plays at the next round end on this server, win or lose. If another player uses an Encore Ticket before then, theirs takes over and yours is spent. Needs a Round End Music equipped; refused and not spent otherwise.",
	function: "Item_EncoreTicket",
	image: "art/items/encore-ticket.webp",
	legacyId: ENCORE_TICKET_ID,
	name: "Encore Ticket",
	price: 2999,
	quality: "Rare",
	type: "Consumable",
};

export const RELEASED_ITEMS: ReleasedItemDef[] = [ENCORE_TICKET];

/** Items whose function the game already handles. */
export const deliverableItems = (
	items: readonly ReleasedItemDef[] = RELEASED_ITEMS,
	functions: readonly string[] = CONSUMABLE_FUNCTIONS
): ReleasedItemDef[] => items.filter((i) => functions.includes(i.function));

/**
 * Adds any deliverable released item missing from the catalog. Existing items
 * are left as they are (staff edits stay). Safe to run often and on several
 * API instances: the unique legacy id turns a race into a no-op. Returns how
 * many were added.
 */
export async function ensureReleasedItems(
	items: readonly ReleasedItemDef[] = deliverableItems()
): Promise<number> {
	if (items.length === 0) {
		return 0;
	}
	const have = new Set(
		(
			await StoreItemModel.find(
				{ legacyId: { $in: items.map((i) => i.legacyId) } },
				{ legacyId: 1 }
			).lean()
		).map((d) => d.legacyId)
	);
	let added = 0;
	for (const item of items.filter((i) => !have.has(i.legacyId))) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: a handful of inserts, each may lose a race on its own
			await StoreItemModel.create({
				...item,
				isGiftable: true,
				isMarketable: true,
				isTradable: true,
				maxLevel: 100,
				minLevel: 1,
			});
			added += 1;
		} catch (err) {
			if (!isDuplicateKeyError(err)) {
				throw err;
			}
		}
	}
	return added;
}
