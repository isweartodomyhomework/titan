// Admin XP rules (#1164): diminishing returns, the server time cap, the
// daily cap and the same-target rule, without a database.
import { describe, expect, test } from "bun:test";

import { adminXpPay, utcDayStart } from "./rules";

const fresh = { sameTarget: false, sourceCount: 0, sourceXp: 0, totalXp: 0 };

describe("adminXpPay", () => {
	test("the first action of the day pays the base", () => {
		expect(adminXpPay("ban", fresh)).toEqual({ cut: "full", xp: 15 });
		expect(adminXpPay("appeal", fresh)).toEqual({ cut: "full", xp: 25 });
	});

	test("actions 11-20 of a source pay half, then a quarter", () => {
		expect(adminXpPay("report", { ...fresh, sourceCount: 9 }).xp).toBe(20);
		expect(adminXpPay("report", { ...fresh, sourceCount: 10 })).toEqual({
			cut: "diminished",
			xp: 10,
		});
		expect(adminXpPay("report", { ...fresh, sourceCount: 20 }).xp).toBe(5);
	});

	test("the same target within 24 h pays nothing", () => {
		expect(adminXpPay("ban", { ...fresh, sameTarget: true })).toEqual({
			cut: "same_target",
			xp: 0,
		});
	});

	test("the daily cap cuts the last action and stops the rest", () => {
		expect(adminXpPay("ban", { ...fresh, totalXp: 390 })).toEqual({
			cut: "daily_cap",
			xp: 10,
		});
		expect(adminXpPay("ban", { ...fresh, totalXp: 400 }).xp).toBe(0);
	});

	test("server time pays in full up to 60 a day", () => {
		const day = { ...fresh, sourceCount: 12, sourceXp: 50, totalXp: 50 };
		expect(adminXpPay("server_time", day)).toEqual({ cut: "full", xp: 10 });
		expect(adminXpPay("server_time", { ...day, sourceXp: 60 })).toEqual({
			cut: "source_cap",
			xp: 0,
		});
	});
});

test("utcDayStart is midnight UTC", () => {
	expect(utcDayStart(new Date("2026-12-21T23:59:59.999Z")).toISOString()).toBe(
		"2026-12-21T00:00:00.000Z"
	);
});
