// The gems and credits side of a bot order: add them once when the items have
// arrived, take them back when Steam reverses the trade. Both run inside the
// caller's transaction, next to the payment row that is unique per offer.
import { ExchangeOrderModel } from "@hype/db";
import { credit, debit, getBalances } from "@hype/db/lib/wallet";

import type { ClientSession, ObjectId } from "../commerce/types";
import { notify } from "../commerce/users";
import { TradebotError } from "./errors";
import { itemsRequired, itemsText, orderTerms, payoutText } from "./products";
import type { OrderLean, PaymentLean } from "./records";

/** Credit the order's fixed payout and write the player's exchange history row. */
export async function creditExchangeOrder(
	order: OrderLean,
	now: Date,
	session: ClientSession
): Promise<{ exchangeOrderId: ObjectId }> {
	const terms = orderTerms(order);
	const { payout, product } = terms;
	if (!Number.isSafeInteger(payout) || payout <= 0 || product === "plus") {
		throw new TradebotError(422, "INVALID_PAYOUT", "This order pays nothing");
	}
	const given = itemsText(terms.give, itemsRequired(terms));
	const [row] = await ExchangeOrderModel.create(
		[
			{
				amount: payout,
				date: now,
				handledAt: now,
				metalRefined: terms.refinedRequired,
				note: `Trade bot: ${given}`,
				status: "delivered",
				steamId: order.steamId,
				type: product === "credits" ? "Buy Credits" : "Buy Gems",
				userId: order.userId,
			},
		],
		{ session }
	);
	if (!row) {
		throw new Error("exchange order insert failed");
	}
	await credit(order.userId, product, payout, {
		meta: { keys: terms.keysRequired, refined: terms.refinedRequired },
		reason:
			product === "credits" ? "exchange.bot-credits" : "exchange.bot-gems",
		ref: { id: row._id, type: "ExchangeOrder" },
		session,
	});
	await notify(
		{
			message: `The bot received your ${given}. You got ${payoutText(terms)}.`,
			payload: { href: "/gems", orderId: String(order._id) },
			recipientId: order.userId,
			title: "Trade complete",
			type: "tradebot.fulfilled",
		},
		session
	);
	return { exchangeOrderId: row._id };
}

/**
 * Take the paid gems or credits back, down to a zero balance: what was already
 * spent cannot be taken. Returns what was really taken.
 */
export async function takeBackPayout(
	payment: PaymentLean,
	session: ClientSession
): Promise<number> {
	const currency = payment.product === "credits" ? "credits" : "gems";
	const balances = await getBalances(payment.userId, session);
	const amount = Math.min(payment.payout ?? 0, balances?.[currency] ?? 0);
	if (amount > 0) {
		await debit(payment.userId, currency, amount, {
			meta: { tradeOfferId: payment.tradeOfferId },
			reason: "exchange.bot-reversed",
			ref: { id: payment._id, type: "KeyPayment" },
			session,
		});
	}
	return amount;
}
