import { describe, expect, test } from "bun:test";

import { codeFitsObjective, MAP_OBJECTIVES } from "./objectives";

describe("codeFitsObjective", () => {
	test("a payload map never fits a bomb task", () => {
		for (const code of [
			"kill_bomb_carrier",
			"kill_bomb_carrier_lvl2",
			"kill_deliver_bomb",
			"reset_bomb",
		]) {
			expect(codeFitsObjective(code, "payload")).toBe(false);
		}
		expect(codeFitsObjective("escort_score", "payload")).toBe(true);
		expect(codeFitsObjective("capture_point", "payload")).toBe(true);
	});

	test("bomb tasks fit mvm_ maps, the carrier one AOT CTF too", () => {
		expect(codeFitsObjective("kill_deliver_bomb", "bomb")).toBe(true);
		expect(codeFitsObjective("kill_bomb_carrier", "flag")).toBe(true);
		expect(codeFitsObjective("reset_bomb", "flag")).toBe(false);
	});

	test("capture tasks need something to capture", () => {
		expect(codeFitsObjective("capture_point", "bomb")).toBe(false);
		expect(codeFitsObjective("capture_point", "players")).toBe(false);
		expect(codeFitsObjective("capture_flag", "points")).toBe(false);
		expect(codeFitsObjective("capture_point", "hill")).toBe(true);
	});

	test("unknown objective and plain codes always fit", () => {
		expect(codeFitsObjective("kill_bomb_carrier", "")).toBe(true);
		for (const objective of MAP_OBJECTIVES) {
			expect(codeFitsObjective("kill", objective)).toBe(true);
		}
		expect(codeFitsObjective("kill_bomb_carrier", "none")).toBe(false);
	});
});
