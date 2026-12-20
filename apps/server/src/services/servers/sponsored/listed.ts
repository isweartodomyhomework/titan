// The live sponsor of each listed server, with the owner's name and picture,
// for the public server list and the server page (titantf/titan#956). The
// rule matches `findServerSponsor` in ./lookup.ts, in three batched reads.
import { SponsoredServerModel, StartupOrderModel } from "@hype/db";
import type { Types } from "mongoose";

import { loadProfileCards } from "../../core/user-cards";

/** A server's sponsor as the public server list shows it. */
export interface ListedSponsor {
	avatar: string;
	/** Stored display name; "" when unset. */
	name: string;
	steamId: string;
}

/**
 * Live sponsors of `serverIds`, keyed by GameServer id string. An order row
 * lasts while its order is active, an adopted row until its paid time is
 * over. The legacy order-IP fallback of `findServerSponsor` is left out: the
 * sync job gives every order a row.
 */
export async function listedServerSponsors(
	serverIds: readonly (Types.ObjectId | string)[],
	now = Date.now()
): Promise<Map<string, ListedSponsor>> {
	const out = new Map<string, ListedSponsor>();
	if (serverIds.length === 0) {
		return out;
	}
	const rows = await SponsoredServerModel.find({
		active: true,
		gameServerId: { $in: serverIds },
	})
		.select({
			gameServerId: 1,
			orderId: 1,
			paidUntil: 1,
			source: 1,
			steamId: 1,
			userId: 1,
		})
		.lean();
	const orderIds = rows
		.filter((row) => row.source === "order" && row.orderId)
		.map((row) => row.orderId);
	const activeOrders = new Set(
		orderIds.length === 0
			? []
			: (
					await StartupOrderModel.find({
						_id: { $in: orderIds },
						status: "active",
					})
						.select({ _id: 1 })
						.lean()
				).map((order) => String(order._id))
	);
	const live = rows.filter((row) =>
		row.source === "order"
			? Boolean(row.orderId && activeOrders.has(String(row.orderId)))
			: !row.paidUntil || row.paidUntil.getTime() > now
	);
	const cards = await loadProfileCards(live.map((row) => row.userId));
	for (const row of live) {
		const card = cards.get(String(row.userId));
		out.set(String(row.gameServerId), {
			avatar: card?.avatar ?? "",
			name: card?.name ?? "",
			steamId: row.steamId || card?.steamId || "",
		});
	}
	return out;
}
