// Who sponsors a game server (titantf/titan#672 S2), for the XP perks
// (services/game/economy/boosts.ts) and the plugin's sponsor section
// (services/game/server-admin/reads.ts).
//
// The `sponsored_servers` row of the server, found by its GameServer `_id`,
// decides. Queries run one after another on purpose: the boost state is read
// inside event transactions, whose single session must not run operations
// in parallel.
import { SponsoredServerModel, StartupOrderModel } from "@hype/db";
import type { Types } from "mongoose";

export interface ServerSponsor {
	steamId: string;
	userId: string;
}

interface ServerRef {
	_id: Types.ObjectId | string;
	address: string;
}

/** The bare host of a "host:port" address. */
export const hostOf = (address: string) => address.split(":")[0] ?? address;

/**
 * Legacy match: an active Startup order whose IP is the server's address
 * ("host:port") or its bare host, newest first.
 */
async function sponsorByOrderIp(server: ServerRef) {
	const order = await StartupOrderModel.findOne({
		ip: { $in: [server.address, hostOf(server.address)] },
		status: "active",
	})
		.sort({ startedAt: -1, _id: -1 })
		.select({ steamId: 1, userId: 1 })
		.lean();
	return order
		? { steamId: order.steamId ?? "", userId: String(order.userId) }
		: null;
}

/** The active sponsor of a game server, or null. */
export async function findServerSponsor(
	server: ServerRef
): Promise<ServerSponsor | null> {
	const row = await SponsoredServerModel.findOne({ gameServerId: server._id })
		.select({
			active: 1,
			orderId: 1,
			paidUntil: 1,
			source: 1,
			steamId: 1,
			userId: 1,
		})
		.lean();
	if (!row) {
		// Fallback while the server has no sponsored_servers row yet (before
		// the sync job first ran, or an order added since): the old IP match.
		// Remove once every sponsored server has a row.
		return sponsorByOrderIp(server);
	}
	if (!row.active) {
		return null;
	}
	// An order row lasts while its order is active, even between two runs of
	// the sync job (billing keeps the order's grace days). An adopted row
	// lasts until its paid time is over.
	const live =
		row.source === "order"
			? Boolean(
					row.orderId &&
						(await StartupOrderModel.exists({
							_id: row.orderId,
							status: "active",
						}))
				)
			: !row.paidUntil || row.paidUntil.getTime() > Date.now();
	return live
		? { steamId: row.steamId ?? "", userId: String(row.userId) }
		: null;
}
