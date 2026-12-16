/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { FortuneReels } from "@hype/contracts/fortune-catalog";

import { spinWinSound, workSound } from "./fortune-sounds";

const MIXED: FortuneReels = ["coin", "rocket", "australium"];

describe("the sound of a spin", () => {
	test("coins, and three of a kind", () => {
		const outcome = { coins: 175, kind: "coins" } as const;
		expect(spinWinSound({ coins: 175, outcome, reels: MIXED })).toBe("coins");
		expect(
			spinWinSound({
				coins: 500,
				outcome,
				reels: ["coin", "coin", "coin"],
			})
		).toBe("big-win");
	});

	test("no win is silent", () => {
		const outcome = { kind: "none" } as const;
		expect(spinWinSound({ coins: 0, outcome, reels: MIXED })).toBeNull();
	});

	test("an action that paid coins instead sounds like coins", () => {
		for (const outcome of [
			{ kind: "attack" },
			{ kind: "raid" },
			{ added: false, kind: "shield" },
		] as const) {
			expect(spinWinSound({ coins: 300, outcome, reels: MIXED })).toBe("coins");
		}
	});

	test("an action that starts has its own sound, or waits for the rocket", () => {
		const of = (outcome: Parameters<typeof spinWinSound>[0]["outcome"]) =>
			spinWinSound({ coins: 0, outcome, reels: MIXED });
		expect(of({ added: true, kind: "shield" })).toBe("shield");
		expect(of({ kind: "raid" })).toBe("raid");
		expect(of({ kind: "spins", spins: 25 })).toBe("bonus-spins");
		expect(of({ kind: "attack" })).toBeNull();
	});
});

test("a build, an upgrade, a repair and the last stage of a map differ", () => {
	expect(workSound({ mapComplete: false, stage: 1 }, false)).toBe("build");
	expect(workSound({ mapComplete: false, stage: 2 }, false)).toBe("upgrade");
	expect(workSound({ mapComplete: false, stage: 2 }, true)).toBe("repair");
	expect(workSound({ mapComplete: true, stage: 3 }, false)).toBe(
		"map-finished"
	);
});
