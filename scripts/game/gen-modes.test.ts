// Game mode files of titan-modes (`bun run game:test`): the generated website
// list stays in step with configs/titan/modes, and the reader refuses what the
// plugin would log as an error.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ROOT, renderGameModes } from "./gen-modes";
import { parseMode, parseSets, readGameModes } from "./modes-ini";

const all = readGameModes(ROOT);

describe("generated files", () => {
	for (const [path, text] of Object.entries(renderGameModes(all))) {
		test(`${path} is up to date (bun run game:modes)`, () => {
			const have = readFileSync(join(ROOT, path), "utf8").replaceAll(
				"\r\n",
				"\n"
			);
			expect(have).toBe(text);
		});
	}
});

describe("mode files", () => {
	test("the modes contracts need are there, with their own objectives", () => {
		const byId = new Map(all.modes.map((m) => [m.id, m]));
		for (const id of ["mvm", "freakfortress", "dodgeball", "tf2ware"]) {
			expect(byId.has(id)).toBe(true);
		}
		const codes = (id: string) =>
			byId.get(id)?.objectives.map((o) => o.code) ?? [];
		expect(codes("freakfortress")).toContain("ff2_boss_damage");
		expect(codes("dodgeball")).toContain("db_kill_fast");
		expect(codes("tf2ware")).toContain("ware_win_minigame");
	});

	test("every source names who gets the objective", () => {
		for (const mode of all.modes) {
			for (const o of mode.objectives) {
				expect(o.sources.length).toBeGreaterThan(0);
			}
		}
	});

	test("a bad line is refused", () => {
		expect(() => parseMode("x", "name = X\n[detect]\nmaps = a_\n")).toThrow(
			"unknown key"
		);
		expect(() =>
			parseMode(
				"x",
				"name = X\n[objective x_a]\nlabel = A\ndescription = B\nevent = player_death\n"
			)
		).toThrow("who=");
		expect(() => parseMode("x", "[detect]\nmap = a_\n")).toThrow("no name");
		expect(() => parseSets("[other]\na = b\n")).toThrow("[sets]");
	});
});
