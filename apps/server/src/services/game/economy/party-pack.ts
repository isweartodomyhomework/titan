// Party Pack (#1065): a consumable that gives everyone on the server where it
// was used +XP_BONUS_PCT.partyPack for PARTY_PACK_SECONDS (boosts.ts reads the
// live row). One live Party Pack per server: a second use is refused before
// the unit is spent. Website XP stays unboosted like every server boost.
import { CheatCodeLockModel, PartyPackModel } from "@hype/db";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { forgetServerBoosts } from "./boosts";

export const PARTY_PACK_FUNCTION = "Item_PartyPack";

export const PARTY_PACK_SECONDS = 30 * 60;

export const PARTY_PACK_ACTIVE_MESSAGE =
	"A Party Pack is already running on this server. The item was not consumed.";

/**
 * Start a Party Pack on the event's server, inside the consume transaction
 * and before the unit is spent. Rejects PARTY_PACK_ACTIVE while one is live.
 * Returns when it ends.
 */
export async function startPartyPack(
	ctx: EventCtx,
	owner: { steamId: string; userId: ObjectId }
): Promise<Date> {
	const serverId = ctx.server._id;
	// Two uses at once on one server write this row first: one retries
	// (WriteConflict) and then sees the other's Party Pack.
	await CheatCodeLockModel.updateOne(
		{ key: `partyPack:${String(serverId)}` },
		{ $inc: { n: 1 } },
		{ session: ctx.session, upsert: true }
	);
	const now = ctx.occurredAt;
	const live = await PartyPackModel.findOne(
		{ expiresAt: { $gt: now }, serverId },
		{ _id: 1 },
		{ session: ctx.session }
	).lean();
	if (live) {
		ctx.reject("PARTY_PACK_ACTIVE", PARTY_PACK_ACTIVE_MESSAGE);
	}
	const expiresAt = new Date(now.getTime() + PARTY_PACK_SECONDS * 1000);
	await PartyPackModel.create(
		[
			{
				eventId: ctx.eventId,
				expiresAt,
				name: ctx.profile?.name ?? "",
				serverId,
				startedAt: now,
				steamId: owner.steamId,
				userId: owner.userId,
			},
		],
		{ session: ctx.session }
	);
	ctx.audit({ partyPackExpiresAt: Math.floor(expiresAt.getTime() / 1000) });
	// The 10 s boost cache would hide it until it expires: drop it once committed.
	ctx.afterCommit(() => forgetServerBoosts(serverId));
	return expiresAt;
}
