import { describe, expect, test } from "bun:test";

import {
	legendLedgerKind,
	legendLedgerKindOf,
	legendLedgerMinute,
	legendModeOfMap,
} from "./legends-ledger";

describe("legendLedgerKindOf", () => {
	test("kills, assists and über have their own kind", () => {
		expect(legendLedgerKindOf("kill")).toBe("kill");
		expect(legendLedgerKindOf("kill_crit")).toBe("kill");
		expect(legendLedgerKindOf("kill_airborne")).toBe("kill");
		expect(legendLedgerKindOf("assist")).toBe("assist");
		expect(legendLedgerKindOf("ubercharge")).toBe("uber");
	});

	test("everything else is damage", () => {
		expect(legendLedgerKindOf("capture_point")).toBe("damage");
		expect(legendLedgerKindOf("heal")).toBe("damage");
		expect(legendLedgerKindOf("finish_contract")).toBe("damage");
	});
});

describe("legendLedgerKind", () => {
	test("a stored kind wins", () => {
		expect(legendLedgerKind("legendKill", 500, true)).toBe("legendKill");
	});

	test("without one: heal below zero, damage with a player, else an order", () => {
		expect(legendLedgerKind(null, -10, false)).toBe("heal");
		expect(legendLedgerKind(undefined, 10, true)).toBe("damage");
		expect(legendLedgerKind("nonsense", 10, false)).toBe("order");
	});
});

describe("legendModeOfMap", () => {
	test("the map prefix", () => {
		expect(legendModeOfMap("mvm_coaltown")).toBe("mvm");
		expect(legendModeOfMap("KOTH_Harvest_Final")).toBe("koth");
		expect(legendModeOfMap("pl_upward")).toBe("pl");
	});

	test("null without a prefix", () => {
		expect(legendModeOfMap("itemtest")).toBeNull();
		expect(legendModeOfMap("")).toBeNull();
		expect(legendModeOfMap(null)).toBeNull();
	});
});

test("legendLedgerMinute rounds down to the UTC minute", () => {
	expect(
		legendLedgerMinute(new Date("2026-12-19T10:00:59.999Z")).toISOString()
	).toBe("2026-12-19T10:00:00.000Z");
});
