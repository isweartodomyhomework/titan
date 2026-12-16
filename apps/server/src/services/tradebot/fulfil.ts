// Items received → the order is paid, exactly once per trade offer and per
// order (Titan+ through the commerce grant function), in one transaction.

import {
	KeyPaymentModel,
	KeyPaymentOrderModel,
	type KeyPaymentOrderStatus,
	mongoose,
	PaymentOrderModel,
	PLUS_MONTH_MS,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { isDuplicateKey } from "../commerce/errors";
import { grantPlusPurchase } from "../commerce/polar";
import type { ClientSession, ObjectId } from "../commerce/types";
import { getProfileByUserId } from "../commerce/users";
import type { TradebotConfig } from "./config";
import { TradebotError, wrapError } from "./errors";
import {
	type Id,
	type OrderLean,
	type PaymentLean,
	type SerializedKeyPayment,
	serializePayment,
	TRADE_STATUS_COMPLETE,
	upsertOfferRecord,
} from "./records";

export interface FulfilInput {
	/** Asset ids of the received keys. Bot: post-trade ids, count must equal keysRequired. */
	assetIds: string[];
	manualById?: Id | undefined;
	note?: string | undefined;
	orderId: string;
	receivedAt: Date;
	source: "bot" | "manual";
	/** Steam trade id of the completed exchange (bot). */
	tradeId?: string | undefined;
	/** Bot: required. Manual: optional real offer id (defaults to the order's offer, else manual:<orderId>). */
	tradeOfferId?: string | undefined;
	/** ETradeStatus the bot saw (bot: must be Complete). */
	tradeStatus?: number | undefined;
}

export interface FulfilResult {
	duplicate: boolean;
	payment: SerializedKeyPayment;
}

const FULFILLABLE: Record<FulfilInput["source"], KeyPaymentOrderStatus[]> = {
	// held: staff accepted the held offer on Steam; the bot fulfils once the trade is Complete
	bot: ["accepted", "held"],
	manual: ["pending", "accepted", "expired", "failed"],
};

/** Earlier payment for this offer (or, for manual fulfils, this order): idempotent replay. */
async function existingPayment(
	input: FulfilInput,
	session?: ClientSession
): Promise<FulfilResult | null> {
	const filters: Record<string, unknown>[] = [];
	if (input.tradeOfferId) {
		filters.push({ tradeOfferId: input.tradeOfferId });
	}
	filters.push({ orderId: input.orderId });
	const rows = await KeyPaymentModel.find({ $or: filters }, null, {
		session,
	}).lean<PaymentLean[]>();
	const byOffer = input.tradeOfferId
		? rows.find((p) => p.tradeOfferId === input.tradeOfferId)
		: undefined;
	if (byOffer) {
		if (String(byOffer.orderId) !== input.orderId) {
			throw new TradebotError(
				409,
				"OFFER_ORDER_MISMATCH",
				"This trade offer already paid a different order"
			);
		}
		return { duplicate: true, payment: serializePayment(byOffer) };
	}
	const byOrder = rows.find((p) => String(p.orderId) === input.orderId);
	if (byOrder) {
		if (input.source === "manual" && !input.tradeOfferId) {
			return { duplicate: true, payment: serializePayment(byOrder) };
		}
		throw new TradebotError(
			409,
			"ALREADY_FULFILLED",
			"Order already fulfilled by another payment"
		);
	}
	return null;
}

/** The order to fulfil, after every status/offer/count check (inside the transaction). */
async function loadFulfillableOrder(
	input: FulfilInput,
	keyCount: number,
	session: ClientSession
): Promise<OrderLean> {
	const order = await KeyPaymentOrderModel.findById(input.orderId, null, {
		session,
	}).lean<OrderLean>();
	if (!order) {
		throw new TradebotError(404, "ORDER_NOT_FOUND", "Order not found");
	}
	if (input.source === "manual" && order.status === "held") {
		throw new TradebotError(
			409,
			"ORDER_HELD",
			"This order's offer is on hold: accept it on Steam once any trade hold is over; the bot fulfils it when the trade is complete"
		);
	}
	if (!FULFILLABLE[input.source].includes(order.status)) {
		throw new TradebotError(
			409,
			"ORDER_NOT_FULFILLABLE",
			`Order is ${order.status}`
		);
	}
	if (input.source === "bot") {
		if (order.tradeOfferId !== input.tradeOfferId) {
			throw new TradebotError(
				409,
				"OFFER_ORDER_MISMATCH",
				"Trade offer does not belong to this order"
			);
		}
		if (input.tradeStatus !== TRADE_STATUS_COMPLETE) {
			throw new TradebotError(
				422,
				"TRADE_NOT_COMPLETE",
				"The Steam trade is not complete"
			);
		}
		if (keyCount !== order.keysRequired) {
			throw new TradebotError(
				422,
				"KEY_COUNT_MISMATCH",
				`Expected ${order.keysRequired} keys, got ${keyCount}`
			);
		}
	}
	return order;
}

/** Offer id recorded for the payment (read inside the transaction: never races a bot claim). */
function paymentOfferId(input: FulfilInput, order: OrderLean): string {
	if (order.tradeOfferId) {
		if (input.tradeOfferId && input.tradeOfferId !== order.tradeOfferId) {
			throw new TradebotError(
				409,
				"OFFER_ORDER_MISMATCH",
				`This order was claimed by trade offer ${order.tradeOfferId}`
			);
		}
		return order.tradeOfferId;
	}
	return input.tradeOfferId ?? `manual:${String(order._id)}`;
}

/** Defence against leaked bot credentials: no asset paid twice, bounded fulfil rate. */
async function assertPaymentLimits(
	assetIds: string[],
	/** Max bot fulfils per hour (null = no rate cap, staff fulfil). */
	hourlyCap: number | null,
	now: Date,
	session: ClientSession
): Promise<void> {
	if (assetIds.length > 0) {
		const reused = await KeyPaymentModel.exists({
			assetIds: { $in: assetIds },
		}).session(session);
		if (reused) {
			throw new TradebotError(
				409,
				"ASSETS_ALREADY_PAID",
				"These keys were already recorded for another payment"
			);
		}
	}
	if (hourlyCap === null) {
		return;
	}
	const lastHour = await KeyPaymentModel.countDocuments(
		{ createdAt: { $gt: new Date(now.getTime() - 3_600_000) }, source: "bot" },
		{ session }
	);
	if (lastHour >= hourlyCap) {
		throw new TradebotError(
			429,
			"FULFIL_RATE_LIMITED",
			"Too many key payments this hour; will retry"
		);
	}
}

interface PaymentContext {
	assetIds: string[];
	config: TradebotConfig;
	input: FulfilInput;
	now: Date;
	order: OrderLean;
	session: ClientSession;
	tradeOfferId: string;
}

/** Billing row (PaymentOrder) of a key payment, unique per offer. */
async function createBillingRow(
	ctx: PaymentContext,
	keys: number,
	amountCents: number
) {
	const { order } = ctx;
	const months = `${order.months} month${order.months > 1 ? "s" : ""}`;
	const keyText = `${keys} TF2 key${keys > 1 ? "s" : ""}`;
	const [paymentOrder] = await PaymentOrderModel.create(
		[
			{
				amountCents,
				billingReason: "purchase",
				currency: "usd",
				polarOrderId: `tf2keys:${ctx.tradeOfferId}`,
				productName: `Titan Plus — ${months} (${keyText})`,
				slug: "titan-plus",
				status: "processing",
				userId: order.userId,
			},
		],
		{ session: ctx.session }
	);
	if (!paymentOrder) {
		throw new Error("payment order insert failed");
	}
	return paymentOrder;
}

/** Ledger row (KeyPayment): unique per offer and per order. */
async function createLedgerRow(
	ctx: PaymentContext,
	keys: number,
	paymentOrderId: ObjectId,
	grant: Awaited<ReturnType<typeof grantPlusPurchase>>
) {
	const { input, order } = ctx;
	const trade =
		input.tradeStatus === undefined
			? {}
			: {
					tradeId: input.tradeId,
					tradeStatus: input.tradeStatus,
					verifiedAt: ctx.now,
				};
	const [payment] = await KeyPaymentModel.create(
		[
			{
				assetIds: ctx.assetIds,
				bonusMonth: grant.bonusMonth,
				grantedMs: grant.grantedMs,
				keys,
				manualById: input.manualById,
				months: order.months,
				note: input.note ?? "",
				orderId: order._id,
				paymentOrderId,
				plusUntil: new Date(grant.plusUntil),
				receivedAt: input.receivedAt,
				source: input.source,
				steamId: order.steamId,
				tradeOfferId: ctx.tradeOfferId,
				...trade,
				userId: order.userId,
			},
		],
		{ session: ctx.session }
	);
	if (!payment) {
		throw new Error("key payment insert failed");
	}
	return payment;
}

/** Billing row, Titan+ grant, ledger row, order → fulfilled, offer record (inside the fulfil transaction). */
async function recordPayment(ctx: PaymentContext): Promise<FulfilResult> {
	const { input, order, session, tradeOfferId } = ctx;
	const profile = await getProfileByUserId(order.userId, session);
	const keys =
		input.source === "bot" ? ctx.assetIds.length : order.keysRequired;
	const amountCents = keys * ctx.config.keyValueCents;
	const paymentOrder = await createBillingRow(ctx, keys, amountCents);
	const grant = await grantPlusPurchase(
		profile,
		{
			amountCents,
			currency: "USD",
			durationMs: order.months * PLUS_MONTH_MS,
			firstTimeEligible: true,
			grantedById: input.manualById,
			paymentOrderId: paymentOrder._id,
		},
		session
	);
	const fulfilledAt = new Date();
	await PaymentOrderModel.updateOne(
		{ _id: paymentOrder._id },
		{
			$set: {
				fulfilledAt,
				fulfilment: { ...grant, keyPaymentOrderId: String(order._id) },
				status: "fulfilled",
			},
		},
		{ session }
	);
	const payment = await createLedgerRow(ctx, keys, paymentOrder._id, grant);
	// Guard on the status AND the offer read in this transaction: a concurrent
	// claim makes this a write conflict (retried) instead of an overwrite.
	const updated = await KeyPaymentOrderModel.updateOne(
		{
			_id: order._id,
			status: order.status,
			tradeOfferId: order.tradeOfferId ?? { $exists: false },
		},
		{
			$set: {
				bonusMonth: grant.bonusMonth,
				fulfilledAt,
				plusUntil: new Date(grant.plusUntil),
				status: "fulfilled",
				tradeOfferId,
			},
			$unset: { open: "" },
		},
		{ session }
	);
	if (updated.modifiedCount !== 1) {
		throw new TradebotError(409, "ORDER_CHANGED", "Order changed, retry");
	}
	await upsertOfferRecord(
		{
			orderId: order._id,
			partner: order.steamId,
			state: "fulfilled",
			tradeOfferId,
			userId: order.userId,
		},
		session
	);
	return {
		duplicate: false,
		payment: serializePayment(payment.toObject() as PaymentLean),
	};
}

/**
 * Keys received → grant Titan+ exactly once per trade offer / order:
 * order → fulfilled, KeyPayment ledger row, PaymentOrder + Titan+ grant
 * (commerce grantPlusPurchase: months, first-time bonus, donation,
 * notification, activity) — all in one transaction.
 */
export async function fulfilOrder(
	input: FulfilInput,
	config: TradebotConfig,
	now = new Date()
): Promise<FulfilResult> {
	if (!mongoose.Types.ObjectId.isValid(input.orderId)) {
		throw new TradebotError(404, "ORDER_NOT_FOUND", "Order not found");
	}
	if (input.source === "bot" && !input.tradeOfferId) {
		throw new TradebotError(400, "OFFER_REQUIRED", "tradeOfferId is required");
	}
	const assetIds = [...new Set(input.assetIds)];
	if (assetIds.length !== input.assetIds.length) {
		throw new TradebotError(400, "DUPLICATE_ASSETS", "Duplicate asset ids");
	}
	const replay = await existingPayment(input);
	if (replay) {
		return replay;
	}
	try {
		return await withTransaction(async (session) => {
			const again = await existingPayment(input, session);
			if (again) {
				return again;
			}
			const order = await loadFulfillableOrder(input, assetIds.length, session);
			const tradeOfferId = paymentOfferId(input, order);
			await assertPaymentLimits(
				assetIds,
				input.source === "bot" ? config.maxBotFulfilsPerHour : null,
				now,
				session
			);
			return recordPayment({
				assetIds,
				config,
				input,
				now,
				order,
				session,
				tradeOfferId,
			});
		});
	} catch (error) {
		// A concurrent fulfil of the same offer/order committed first.
		if (isDuplicateKey(error)) {
			const winner = await existingPayment(input);
			if (winner) {
				return winner;
			}
			throw wrapError(
				error,
				409,
				"ALREADY_FULFILLED",
				"Order already fulfilled by another payment"
			);
		}
		throw error;
	}
}
