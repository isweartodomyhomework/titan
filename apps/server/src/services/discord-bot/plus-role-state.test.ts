import { describe, expect, test } from "bun:test";

import { plusRoleState } from "./plus-role-state";

const now = new Date("2026-12-19T12:00:00Z");
const later = new Date("2026-12-19T18:00:00Z");
const earlier = new Date("2026-12-19T11:00:00Z");
const base = { now, plusActive: true, plusRule: true };

describe("plusRoleState (#964)", () => {
	test("no Titan+: no role is due", () => {
		expect(
			plusRoleState({
				...base,
				plusActive: false,
				row: { held: 1, nextAt: later, outcome: "ok" },
			})
		).toBeNull();
	});

	test("no Titan+ role rule: off, never claimed as given", () => {
		expect(
			plusRoleState({
				...base,
				plusRule: false,
				row: { held: 1, nextAt: later, outcome: "ok" },
			})
		).toBe("off");
	});

	test("no report yet, or a check due again: pending", () => {
		expect(plusRoleState({ ...base, row: null })).toBe("pending");
		expect(plusRoleState({ ...base, row: { nextAt: later } })).toBe("pending");
		expect(
			plusRoleState({
				...base,
				row: { held: 1, nextAt: earlier, outcome: "ok" },
			})
		).toBe("pending");
	});

	test("the bot's last report decides", () => {
		const row = (outcome: string, held = 1) => ({
			held,
			nextAt: later,
			outcome,
		});
		expect(plusRoleState({ ...base, row: row("ok") })).toBe("given");
		expect(plusRoleState({ ...base, row: row("ok", 0) })).toBe("pending");
		expect(plusRoleState({ ...base, row: row("absent", 0) })).toBe("absent");
		expect(plusRoleState({ ...base, row: row("failed") })).toBe("failed");
	});
});
