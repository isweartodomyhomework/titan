// Staff lists of the key payment console (/admin/commerce/key-payments):
// orders and the ledger of received keys, numbered pages, newest first unless
// asked for oldest first. Both are searchable: each word must appear in the
// order code (orders only), SteamID or trade offer id, or in the player's
// name or SteamID. Payments filter by source and refund flag.
import { KeyPaymentModel, KeyPaymentOrderModel, ProfileModel } from "@hype/db";
import { pageResult, parsePage } from "@hype/db/lib/pagination";

import { sortBy } from "../commerce/sort";
import type { ObjectId } from "../commerce/types";
import { searchWords } from "../core/list-search";
import { findRowsPage, type RowsSearch } from "../core/list-search-rows";
import { STUCK_AFTER_MS, type TradebotConfig } from "./config";
import {
	type OrderLean,
	type PaymentLean,
	serializeOrder,
	serializePayment,
} from "./records";

interface ProfileName {
	avatar?: string;
	name?: string;
	userId: ObjectId;
}

async function namesFor(userIds: ObjectId[]) {
	const rows = await ProfileModel.find(
		{ userId: { $in: userIds } },
		"userId name avatar"
	).lean<ProfileName[]>();
	return new Map(
		rows.map((p) => [
			String(p.userId),
			{ avatar: p.avatar ?? "", name: p.name ?? "" },
		])
	);
}

type ListSort = "newest" | "oldest";

/** Newest first unless the staff member asked for oldest first. */
const orderOf = (sort: ListSort | undefined) => {
	const dir: 1 | -1 = sort === "oldest" ? 1 : -1;
	return sortBy(["createdAt", dir], ["_id", dir]);
};

/** Where an order search looks: code, SteamID, trade offer id, player. */
const ORDER_SEARCH: RowsSearch = {
	fields: ["code", "steamId", "tradeOfferId"],
	person: { by: "userId", field: "userId" },
};

/** Where a payment search looks: SteamID, trade offer id, player. */
const PAYMENT_SEARCH: RowsSearch = {
	fields: ["steamId", "tradeOfferId"],
	person: { by: "userId", field: "userId" },
};

export async function adminListOrders(
	query: {
		limit?: number | undefined;
		page?: number | undefined;
		q?: string | undefined;
		sort?: ListSort | undefined;
		status?: string | undefined;
		stuck?: boolean | undefined;
	},
	config: TradebotConfig,
	now = new Date()
) {
	const { page, limit, skip } = parsePage(query);
	const base: Record<string, unknown> = {};
	if (query.status) {
		base.status = query.status;
	}
	if (query.stuck) {
		base.status = "accepted";
		base.acceptedAt = { $lt: new Date(now.getTime() - STUCK_AFTER_MS) };
	}
	const [rows, total] = await findRowsPage<OrderLean>(
		KeyPaymentOrderModel,
		base,
		searchWords(query.q),
		ORDER_SEARCH,
		{ limit, skip, sort: orderOf(query.sort) }
	);
	const names = await namesFor(rows.map((r) => r.userId));
	return pageResult(
		rows.map((o) => ({
			...serializeOrder(o, config, now.getTime()),
			steamId: o.steamId,
			user: names.get(String(o.userId)) ?? { avatar: "", name: "" },
			userId: String(o.userId),
		})),
		total,
		{ limit, page }
	);
}

export async function adminListPayments(query: {
	limit?: number | undefined;
	page?: number | undefined;
	q?: string | undefined;
	refund?: "clean" | "flagged" | undefined;
	sort?: ListSort | undefined;
	source?: "bot" | "manual" | undefined;
}) {
	const { page, limit, skip } = parsePage(query);
	const base: Record<string, unknown> = {};
	if (query.source) {
		base.source = query.source;
	}
	if (query.refund) {
		// A clean payment has no flag time (missing or null).
		base["refund.flaggedAt"] =
			query.refund === "flagged" ? { $ne: null } : { $eq: null };
	}
	const [[rows, total], totals] = await Promise.all([
		findRowsPage<PaymentLean>(
			KeyPaymentModel,
			base,
			searchWords(query.q),
			PAYMENT_SEARCH,
			{ limit, skip, sort: orderOf(query.sort) }
		),
		KeyPaymentModel.aggregate<{ keys: number; payments: number }>([
			{ $match: { "refund.flaggedAt": { $exists: false } } },
			{ $group: { _id: null, keys: { $sum: "$keys" }, payments: { $sum: 1 } } },
		]),
	]);
	const names = await namesFor(rows.map((r) => r.userId));
	return {
		...pageResult(
			rows.map((p) => ({
				...serializePayment(p),
				user: names.get(String(p.userId)) ?? { avatar: "", name: "" },
			})),
			total,
			{ limit, page }
		),
		totals: { keys: totals[0]?.keys ?? 0, payments: totals[0]?.payments ?? 0 },
	};
}
