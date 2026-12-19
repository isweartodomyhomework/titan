import { describe, expect, test } from "bun:test";

import {
	DEFAULT_VIEW,
	viewFromQuery,
	viewHref,
	viewOf,
} from "./hub-url";

describe("hub view in the URL", () => {
	test("reads the params, unknown values fall back", () => {
		expect(viewFromQuery({ kind: "side", status: "ready" })).toEqual(
			viewOf({ kind: ["side"], status: ["ready"] })
		);
		expect(viewFromQuery({ kind: "boss", sort: ["az", "reward"] })).toEqual(
			viewOf({ sort: "az" })
		);
		expect(viewFromQuery({})).toEqual(DEFAULT_VIEW);
		// Links from before the status filter.
		expect(viewFromQuery({ kind: "all", show: "done" })).toEqual(
			viewOf({ status: ["claimed", "ended"] })
		);
	});

	test("writes the shortest URL", () => {
		expect(viewHref(DEFAULT_VIEW)).toBe("/contracts");
		expect(viewHref(viewOf({ kind: ["quest"] }))).toBe(
			"/contracts?kind=quest"
		);
		expect(viewHref(viewOf({ sort: "ending", status: [] }))).toBe(
			"/contracts?status=any&sort=ending"
		);
	});
});
