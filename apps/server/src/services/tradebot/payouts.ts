// Gem withdrawals sent by the bot. Off until it is switched on and the start
// date has passed (./config payoutsOpen); staff deliver by hand until then, and
// any withdrawal they do not hand over stays in their queue.
//
//   approve (staff) → claim (bot, once) → sent (offer id) → active → settle
//
// The bot only learns what an approved withdrawal says: how much Refined
// Metal, for which account. The order stays "pending" all the way and moves
// once, to delivered or refunded, in the same transaction as the player's
// gems. Nothing is sent a second time by itself: whatever is unclear ends in
// "review" and waits for staff.
import type {
	BotPayoutOpen,
	BotPayoutOrder,
	BotPayoutState,
} from "@hype/contracts/bot-exchange";
import { ExchangeOrderModel } from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { withTransaction } from "@hype/db/lib/tx";

import { SCRAP_PER_REFINED } from "../commerce/constants";
import { isDuplicateKey } from "../commerce/errors";
import { settleUser } from "../commerce/order-settle";
import type { ClientSession, ObjectId } from "../commerce/types";
import { notify } from "../commerce/users";
import { payoutsOpen, type TradebotConfig } from "./config";
import { TradebotError, wrapError } from "./errors";
import {
	conflict,
	findOrder,
	type PayoutOrderLean,
	payoutMessage,
	payoutTarget,
	WITHDRAWAL,
} from "./payout-order";
import { TRADE_STATUS_COMPLETE } from "./records";

const DAY_MS = 86_400_000;

/** Refined already promised to offers in the last 24 hours (failed ones gave it back). */
async function sentToday(now: Date, session: ClientSession): Promise<number> {
	const [row] = await ExchangeOrderModel.aggregate<{ scrap: number }>([
		{
			$match: {
				"payout.claimedAt": { $gt: new Date(now.getTime() - DAY_MS) },
				"payout.state": { $in: ["sending", "sent", "done", "review"] },
				type: WITHDRAWAL.type,
			},
		},
		{ $group: { _id: null, scrap: { $sum: "$amount" } } },
	]).session(session);
	return (row?.scrap ?? 0) / SCRAP_PER_REFINED;
}

/** The order is no longer something the bot may send: staff look at it. */
const toReview = (orderId: ObjectId, reason: string, session: ClientSession) =>
	ExchangeOrderModel.updateOne(
		{ _id: orderId, ...WITHDRAWAL, "payout.state": "approved" },
		{ $set: { "payout.reason": reason, "payout.state": "review" } },
		{ session }
	);

/**
 * The bot takes the oldest approved withdrawal. It can be taken once, and only
 * while no other one is being sent (unique index), so a repeated or parallel
 * claim never hands out a second one.
 */
export async function claimPayout(
	config: TradebotConfig,
	now = new Date()
): Promise<BotPayoutOrder | null> {
	if (!payoutsOpen(config, now)) {
		return null;
	}
	try {
		return await withTransaction(async (session) => {
			const order = await ExchangeOrderModel.findOne(
				{ ...WITHDRAWAL, "payout.state": "approved" },
				null,
				{ session }
			)
				.sort({ "payout.approvedAt": 1 })
				.lean<PayoutOrderLean>();
			if (!order) {
				return null;
			}
			let target: BotPayoutOrder;
			try {
				target = await payoutTarget(order, config, session);
			} catch (error) {
				if (!(error instanceof TradebotError)) {
					throw error;
				}
				await toReview(order._id, error.code, session);
				return null;
			}
			const today = await sentToday(now, session);
			if (today + target.refined > config.payouts.dailyRefined) {
				return null; // stays approved; taken once the day has room again
			}
			const { modifiedCount } = await ExchangeOrderModel.updateOne(
				{ _id: order._id, ...WITHDRAWAL, "payout.state": "approved" },
				{ $set: { "payout.claimedAt": now, "payout.state": "sending" } },
				{ session }
			);
			return modifiedCount === 1 ? target : null;
		});
	} catch (error) {
		if (isDuplicateKey(error)) {
			throw wrapError(
				error,
				409,
				"PAYOUT_BUSY",
				"Another withdrawal is still being sent"
			);
		}
		throw error;
	}
}

/** The offer exists on Steam (not confirmed yet). 409 = the bot must cancel it. */
export async function recordPayoutSent(
	input: { assetIds: string[]; orderId: string; tradeOfferId: string },
	now = new Date()
): Promise<{ recorded: true }> {
	const order = await findOrder(input.orderId);
	const { payout } = order;
	if (
		payout?.tradeOfferId === input.tradeOfferId &&
		(payout.state === "sent" || payout.state === "done")
	) {
		return { recorded: true };
	}
	const unique = new Set(input.assetIds);
	if (
		unique.size !== input.assetIds.length ||
		unique.size * SCRAP_PER_REFINED !== order.amount
	) {
		throw conflict(
			"PAYOUT_MISMATCH",
			"The offer does not hold what the withdrawal says"
		);
	}
	const { modifiedCount } = await ExchangeOrderModel.updateOne(
		{ _id: order._id, ...WITHDRAWAL, "payout.state": "sending" },
		{
			$set: {
				"payout.assetIds": input.assetIds,
				"payout.sentAt": now,
				"payout.state": "sent",
				"payout.tradeOfferId": input.tradeOfferId,
			},
		}
	);
	if (modifiedCount !== 1) {
		throw conflict("PAYOUT_NOT_OPEN", "This withdrawal has no open claim");
	}
	return { recorded: true };
}

/** The offer was confirmed: the player can accept it now. Told once. */
export function recordPayoutActive(
	input: { orderId: string; tradeOfferId: string },
	now = new Date()
): Promise<{ notified: boolean }> {
	return withTransaction(async (session) => {
		const order = await ExchangeOrderModel.findOneAndUpdate(
			{
				_id: input.orderId,
				...WITHDRAWAL,
				"payout.activeAt": { $exists: false },
				"payout.state": "sent",
				"payout.tradeOfferId": input.tradeOfferId,
			},
			{ $set: { "payout.activeAt": now } },
			{ session }
		).lean<PayoutOrderLean>();
		if (!order) {
			return { notified: false };
		}
		await notify(
			{
				message: `The titan.tf bot sent you a trade offer with ${order.amount / SCRAP_PER_REFINED} refined. Accept it on Steam; it asks for nothing back.`,
				payload: {
					href: `https://steamcommunity.com/tradeoffer/${input.tradeOfferId}/`,
					orders: [input.orderId],
				},
				recipientId: order.userId,
				title: "Your metal is ready",
				type: "exchange.offer",
			},
			session
		);
		return { notified: true };
	});
}

export type PayoutResult = "delivered" | "failed";

/**
 * Steam's final word on an offer the bot made. delivered needs a complete
 * trade; failed (declined, expired, cancelled: the metal never left) gives the
 * gems and the stock back. Either happens once, replays change nothing.
 */
export function settlePayout(
	input: {
		orderId: string;
		reason?: string | undefined;
		result: PayoutResult;
		tradeId?: string | undefined;
		tradeOfferId: string;
		tradeStatus?: number | undefined;
	},
	now = new Date()
): Promise<{ duplicate: boolean; state: BotPayoutState }> {
	const delivered = input.result === "delivered";
	if (
		delivered &&
		!(input.tradeStatus === TRADE_STATUS_COMPLETE && input.tradeId)
	) {
		throw new TradebotError(
			422,
			"TRADE_NOT_COMPLETE",
			"Only a complete Steam trade delivers a withdrawal"
		);
	}
	const state = delivered ? "done" : "returned";
	return withTransaction(async (session) => {
		const order = await ExchangeOrderModel.findOneAndUpdate(
			{
				_id: input.orderId,
				...WITHDRAWAL,
				"payout.state": "sent",
				"payout.tradeOfferId": input.tradeOfferId,
			},
			{
				$set: {
					handledAt: now,
					"payout.state": state,
					status: delivered ? "delivered" : "refunded",
					...(input.reason ? { "payout.reason": input.reason } : {}),
					...(input.tradeId ? { "payout.tradeId": input.tradeId } : {}),
					...(input.tradeStatus === undefined
						? {}
						: { "payout.tradeStatus": input.tradeStatus }),
				},
			},
			{ returnDocument: "after", session }
		).lean<PayoutOrderLean>();
		if (!order) {
			const existing = await findOrder(input.orderId, session);
			if (
				existing.payout?.tradeOfferId !== input.tradeOfferId ||
				existing.payout.state === "sending"
			) {
				throw conflict(
					"PAYOUT_NOT_OPEN",
					"This offer does not belong to the withdrawal"
				);
			}
			return { duplicate: true, state: existing.payout.state };
		}
		await settleUser(
			delivered ? "deliver" : "refund",
			String(order.userId),
			[order],
			session
		);
		return { duplicate: false, state };
	});
}

/** Reasons that prove no offer exists and the player has to fix something. */
const PLAYER_REASONS = new Set(["ESCROW", "TRADE_URL", "CANNOT_TRADE"]);

/**
 * The bot could not finish a withdrawal. Before an offer existed and because
 * of the player's account: gems and stock back. Everything else (no metal, an
 * unclear send, a trade Steam took back): staff decide.
 */
export function releasePayout(
	input: { orderId: string; reason: string },
	now = new Date()
): Promise<{ state: BotPayoutState }> {
	return withTransaction(async (session) => {
		const refund = PLAYER_REASONS.has(input.reason);
		const order = await ExchangeOrderModel.findOneAndUpdate(
			{
				_id: input.orderId,
				...WITHDRAWAL,
				"payout.state": refund ? "sending" : { $in: ["sending", "sent"] },
			},
			{
				$set: {
					"payout.reason": input.reason,
					"payout.state": refund ? "returned" : "review",
					...(refund ? { handledAt: now, status: "refunded" } : {}),
				},
			},
			{ returnDocument: "after", session }
		).lean<PayoutOrderLean>();
		if (!order) {
			const existing = await findOrder(input.orderId, session);
			if (existing.payout?.reason === input.reason) {
				return { state: existing.payout.state };
			}
			throw conflict("PAYOUT_NOT_OPEN", "This withdrawal has no open claim");
		}
		if (refund) {
			await settleUser("refund", String(order.userId), [order], session);
		}
		return { state: refund ? "returned" : "review" };
	});
}

/** Claims and offers the bot has to finish (also while new ones are switched off). */
export async function listOpenPayouts(limit = 100): Promise<BotPayoutOpen[]> {
	const rows = await ExchangeOrderModel.find({
		...WITHDRAWAL,
		"payout.state": { $in: ["sending", "sent"] },
	})
		.sort({ "payout.claimedAt": 1 })
		.limit(limit)
		.lean<PayoutOrderLean[]>();
	return rows.map((r) => ({
		active: Boolean(r.payout?.activeAt),
		claimedAt: isoOrNull(r.payout?.claimedAt),
		message: payoutMessage(String(r._id)),
		orderId: String(r._id),
		refined: r.amount / SCRAP_PER_REFINED,
		state: r.payout?.state as "sending" | "sent",
		steamId: r.steamId ?? "",
		// The link's token is only handed out with a claim.
		token: "",
		tradeOfferId: r.payout?.tradeOfferId ?? null,
	}));
}
