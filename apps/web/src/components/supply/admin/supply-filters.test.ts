import { describe, expect, test } from "bun:test";

import {
	OFFER_SORTS,
	OFFER_STATES,
	ORDER_SORTS,
	ORDER_STATUSES,
	offersQuery,
	pick,
	supplyOrdersQuery,
} from "./supply-filters";

describe("supply staff list filters", () => {
	test("the offers query sends only the filters in use", () => {
		expect(offersQuery({ q: "  ", sort: "newest", state: "all" }, 1)).toEqual({
			limit: 20,
			page: 1,
			q: undefined,
			sort: undefined,
			state: undefined,
		});
		expect(
			offersQuery({ q: " Winter crate ", sort: "title", state: "live" }, 2)
		).toEqual({
			limit: 20,
			page: 2,
			q: "Winter crate",
			sort: "title",
			state: "live",
		});
	});

	test("the order query keeps the offer and drops the defaults", () => {
		expect(
			supplyOrdersQuery(
				{ offerId: undefined, player: "", sort: "newest", status: "all" },
				1
			)
		).toEqual({
			limit: 20,
			offerId: undefined,
			page: 1,
			player: undefined,
			sort: undefined,
			status: undefined,
		});
		expect(
			supplyOrdersQuery(
				{ offerId: "a1", player: " 7656 ", sort: "due", status: "queued" },
				3
			)
		).toMatchObject({
			offerId: "a1",
			player: "7656",
			sort: "due",
			status: "queued",
		});
	});

	test("an address bar value is kept only when it is a choice", () => {
		expect(pick(OFFER_STATES, "sold_out")).toBe("sold_out");
		expect(pick(OFFER_STATES, "gone")).toBe("all");
		expect(pick(OFFER_SORTS, "price")).toBe("newest");
		expect(pick(ORDER_SORTS, "due")).toBe("due");
		expect(pick(ORDER_STATUSES, "")).toBe("all");
	});
});
