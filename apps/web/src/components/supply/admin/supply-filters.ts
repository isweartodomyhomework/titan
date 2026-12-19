// Choices and API queries of the Supply Store staff lists (offers table and
// order queue). Pure: the address bar values come in as strings and anything
// that is not a choice falls back to the first one.
import type {
	SupplyOfferSort,
	SupplyOfferState,
	SupplyOrderSort,
	SupplyOrderStatus,
} from "@hype/contracts/supply";

interface Choice<T extends string> {
	label: string;
	value: T;
}

export type OfferStateFilter = SupplyOfferState | "all";
export type OrderStatusFilter = SupplyOrderStatus | "all";

export const OFFER_STATES: readonly Choice<OfferStateFilter>[] = [
	{ label: "All", value: "all" },
	{ label: "Live", value: "live" },
	{ label: "Scheduled", value: "scheduled" },
	{ label: "Sold out", value: "sold_out" },
	{ label: "Ended", value: "ended" },
];

export const OFFER_SORTS: readonly Choice<SupplyOfferSort>[] = [
	{ label: "Newest start", value: "newest" },
	{ label: "Oldest start", value: "oldest" },
	{ label: "Title A to Z", value: "title" },
];

export const ORDER_STATUSES: readonly Choice<OrderStatusFilter>[] = [
	{ label: "All", value: "all" },
	{ label: "Queued", value: "queued" },
	{ label: "Delivered", value: "delivered" },
	{ label: "Failed", value: "failed" },
	{ label: "Refunded", value: "refunded" },
	{ label: "Cancelled", value: "cancelled" },
];

export const ORDER_SORTS: readonly Choice<SupplyOrderSort>[] = [
	{ label: "Newest first", value: "newest" },
	{ label: "Oldest first", value: "oldest" },
	{ label: "Delivery due soonest", value: "due" },
];

/** `value` when it is one of the choices, else the first choice. */
export function pick<T extends string>(
	choices: readonly Choice<T>[],
	value: string
): T {
	const found = choices.find((c) => c.value === value);
	return (found ?? (choices[0] as Choice<T>)).value;
}

const PAGE_SIZE = 20;

/** Query of GET /api/commerce/admin/supply/offers: only the filters in use. */
export function offersQuery(
	view: { q: string; sort: SupplyOfferSort; state: OfferStateFilter },
	page: number
) {
	return {
		limit: PAGE_SIZE,
		page,
		q: view.q.trim() || undefined,
		sort: view.sort === "newest" ? undefined : view.sort,
		state: view.state === "all" ? undefined : view.state,
	};
}

/** Query of GET /api/commerce/admin/supply/orders: only the filters in use. */
export function supplyOrdersQuery(
	view: {
		offerId: string | undefined;
		player: string;
		sort: SupplyOrderSort;
		status: OrderStatusFilter;
	},
	page: number
) {
	return {
		limit: PAGE_SIZE,
		offerId: view.offerId,
		page,
		player: view.player.trim() || undefined,
		sort: view.sort === "newest" ? undefined : view.sort,
		status: view.status === "all" ? undefined : view.status,
	};
}
