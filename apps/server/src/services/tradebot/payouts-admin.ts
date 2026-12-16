// Withdrawals by the bot, the staff's side: hand one over, take it back, and
// the list in the admin.
import type { BotPayoutList } from "@hype/contracts/bot-exchange";
import { ExchangeOrderModel, ProfileModel } from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { SCRAP_PER_REFINED } from "../commerce/constants";
import { orderDate } from "../commerce/exchange";
import type { ObjectId } from "../commerce/types";
import { PAYOUTS_NOT_BEFORE, payoutsOpen, type TradebotConfig } from "./config";
import {
	assertOpen,
	conflict,
	findOrder,
	PAYOUT_SENDING_MAX_MS,
	type PayoutOrderLean,
	payoutTarget,
	WITHDRAWAL,
} from "./payout-order";

/** Staff hand one withdrawal to the bot. Also from review, when no offer was ever made. */
export async function approvePayout(
	orderId: string,
	actor: StaffActor,
	config: TradebotConfig,
	now = new Date()
): Promise<{ approved: boolean }> {
	assertOpen(config, now);
	return await withTransaction(async (session) => {
		const order = await findOrder(orderId, session);
		if (order.payout?.state === "approved") {
			return { approved: true };
		}
		const { refined, steamId } = await payoutTarget(order, config, session);
		const { modifiedCount } = await ExchangeOrderModel.updateOne(
			{
				_id: order._id,
				...WITHDRAWAL,
				$or: [
					{ payout: { $exists: false } },
					{
						"payout.state": "review",
						"payout.tradeOfferId": { $exists: false },
					},
				],
			},
			{
				$set: {
					payout: {
						approvedAt: now,
						approvedById: actor.id,
						state: "approved",
					},
				},
			},
			{ session }
		);
		if (modifiedCount !== 1) {
			throw conflict(
				"PAYOUT_NOT_OPEN",
				"This withdrawal is closed or the bot already made an offer for it"
			);
		}
		await logStaffAction(
			actor,
			`approved withdrawal ${orderId} for the trade bot (${refined} refined to ${steamId})`,
			{ session }
		);
		return { approved: true };
	});
}

/**
 * Take a withdrawal back from the bot. Before the claim it returns to the
 * staff queue. A claim that has no offer id after ten minutes goes to review:
 * staff must look at the bot's sent offers on Steam before they act on it.
 */
export function takeBackPayout(
	orderId: string,
	actor: StaffActor,
	now = new Date()
): Promise<{ state: "none" | "review" }> {
	return withTransaction(async (session) => {
		const back = await ExchangeOrderModel.updateOne(
			{ _id: orderId, ...WITHDRAWAL, "payout.state": "approved" },
			{ $unset: { payout: "" } },
			{ session }
		);
		const stale =
			back.modifiedCount === 1
				? back
				: await ExchangeOrderModel.updateOne(
						{
							_id: orderId,
							...WITHDRAWAL,
							"payout.claimedAt": {
								$lt: new Date(now.getTime() - PAYOUT_SENDING_MAX_MS),
							},
							"payout.state": "sending",
						},
						{ $set: { "payout.reason": "STAFF", "payout.state": "review" } },
						{ session }
					);
		if (stale.modifiedCount !== 1) {
			throw conflict(
				"PAYOUT_BUSY",
				"The bot is working on this withdrawal. Wait for it to finish."
			);
		}
		const state = back.modifiedCount === 1 ? "none" : "review";
		await logStaffAction(
			actor,
			`took withdrawal ${orderId} back from the trade bot${state === "review" ? " for review" : ""}`,
			{ session }
		);
		return { state };
	});
}

/** Open withdrawals and the latest ones the bot handled. */
export async function adminListPayouts(
	config: TradebotConfig,
	now = new Date(),
	limit = 100
): Promise<BotPayoutList> {
	const rows = await ExchangeOrderModel.find({
		$or: [{ status: "pending" }, { payout: { $exists: true } }],
		type: WITHDRAWAL.type,
	})
		.sort({ _id: -1 })
		.limit(limit)
		.lean<PayoutOrderLean[]>();
	const profiles = await ProfileModel.find(
		{ userId: { $in: rows.map((r) => r.userId) } },
		"userId name"
	).lean<{ name?: string; userId: ObjectId }[]>();
	const names = new Map(profiles.map((p) => [String(p.userId), p.name ?? ""]));
	return {
		enabled: payoutsOpen(config, now),
		items: rows.map((r) => ({
			approvedAt: isoOrNull(r.payout?.approvedAt),
			date: orderDate(r).toISOString(),
			id: String(r._id),
			name: names.get(String(r.userId)) ?? "",
			reason: r.payout?.reason ?? null,
			refined: Math.floor(r.amount / SCRAP_PER_REFINED),
			state: r.payout?.state ?? null,
			steamId: r.steamId ?? "",
			tradeOfferId: r.payout?.tradeOfferId ?? null,
		})),
		maxRefined: config.payouts.maxRefined,
		notBefore: PAYOUTS_NOT_BEFORE.toISOString(),
	};
}

/** Withdrawals waiting for a person: in review, or claimed and never sent. */
export const countPayoutsForStaff = (now = new Date()): Promise<number> =>
	ExchangeOrderModel.countDocuments({
		$or: [
			{ "payout.state": "review" },
			{
				"payout.claimedAt": {
					$lt: new Date(now.getTime() - PAYOUT_SENDING_MAX_MS),
				},
				"payout.state": "sending",
			},
		],
		status: "pending",
	});
