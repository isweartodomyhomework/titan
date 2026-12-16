import { describe, expect, it } from "bun:test";

import { isToldHere, tellHere } from "./told-here";

describe("told here", () => {
	it("holds a type back for as long as a page tells it", () => {
		expect(isToldHere("jackpot.won")).toBe(false);
		const first = tellHere(["jackpot.won", "jackpot.lost"]);
		const second = tellHere(["jackpot.won"]);
		expect(isToldHere("jackpot.won")).toBe(true);
		expect(isToldHere("jackpot.refunded")).toBe(false);
		first();
		expect(isToldHere("jackpot.won")).toBe(true);
		expect(isToldHere("jackpot.lost")).toBe(false);
		second();
		expect(isToldHere("jackpot.won")).toBe(false);
	});
});
