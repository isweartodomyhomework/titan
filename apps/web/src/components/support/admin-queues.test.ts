/// <reference types="bun" />

// The staff ticket list counts the queue it shows (#857): the header said
// "79 open" over both queues while the Open tab listed the Support queue only.
import { describe, expect, test } from "bun:test";

import { openIn, queueParam } from "./admin-queues";

const queues = [
	{ count: 2, key: "support", label: "Support" },
	{ count: 77, key: "maps", label: "Maps" },
];

describe("admin ticket queues", () => {
	test("?queue= picks Maps, anything else is Support", () => {
		expect(queueParam("maps")).toBe("maps");
		expect(queueParam("support")).toBe("support");
		expect(queueParam(undefined)).toBe("support");
		expect(queueParam("everything")).toBe("support");
	});

	test("the open count is the shown queue's, not the sum", () => {
		expect(openIn(queues, "support")).toBe(2);
		expect(openIn(queues, "maps")).toBe(77);
		expect(openIn([], "maps")).toBe(0);
	});
});
