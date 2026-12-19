// Opening a Supply Drop / Supply Chest Fragment from the website inventory
// (#922): the same use-up and roll as the in-game `store.use`, through
// `runSiteAction` (one transaction, only a row of the signed-in player). The
// result names what it gave; the rev watches tell a running game server.
import type { FragmentOpenResult } from "@hype/contracts/inventory";
import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import { FRAGMENT_ROLLS } from "@hype/game-contract";

import { runSiteAction } from "../core/site-ctx";
import type { ObjectId } from "../core/types";
import { type StoreItemDoc, toItemRef } from "./items";
import { openFragment } from "./use";

/** Open one fragment the user owns; 404 when it is not theirs, 409 when it is not a fragment. */
export async function openFragmentOnSite(
	userId: string,
	inventoryId: string
): Promise<FragmentOpenResult> {
	return await runSiteAction(
		{
			ledgerRef: {
				id: new mongoose.Types.ObjectId(inventoryId),
				type: "InventoryItem",
			},
			type: "site.store.openFragment",
			userId,
		},
		async (ctx) => {
			const row = await InventoryItemModel.findOne(
				{ _id: inventoryId, userId: ctx.userId },
				{ itemId: 1 },
				{ session: ctx.session }
			).lean<{ itemId: ObjectId }>();
			if (!row) {
				return ctx.reject("NOT_FOUND", "You do not own this item.");
			}
			const item = await StoreItemModel.findById(row.itemId, null, {
				session: ctx.session,
			}).lean<StoreItemDoc>();
			if (!(item && Object.hasOwn(FRAGMENT_ROLLS, item.function ?? ""))) {
				return ctx.reject(
					"NOT_A_FRAGMENT",
					"Only Supply Drop and Supply Chest Fragments can be opened here."
				);
			}
			const granted = await openFragment(ctx, item, inventoryId);
			const { name } = toItemRef(item);
			const got = granted.map((g) => `${g.quality} ${g.name}`).join(", ");
			return {
				items: granted.map((g) => ({
					inventoryId: g.inventoryId,
					name: g.name,
					quality: g.quality,
					type: g.type,
				})),
				message: got
					? `You opened a ${name} and got: ${got}.`
					: `You opened a ${name}, but it held nothing this time.`,
			};
		}
	);
}
