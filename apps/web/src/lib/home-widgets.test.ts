/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { NavLayout } from "@hype/contracts/nav-layout";

import {
	arrangeWidgets,
	DEFAULT_HOME_WIDGETS,
	HOME_EVENT_WIDGETS,
	HOME_WIDGET_IDS,
	HOME_WIDGETS_SECTION,
	isDefaultWidgets,
	moveWidget,
	newerLayout,
	resetWidgets,
	toggleWidget,
} from "./home-widgets";

const T0 = new Date("2026-12-19T00:00:00.000Z");
const T1 = new Date("2026-12-19T00:00:01.000Z");

const saved = (order: string[], hidden: string[] = []): NavLayout => ({
	sections: [{ hidden, id: HOME_WIDGETS_SECTION, order }],
	updatedAt: T0.toISOString(),
	version: 1,
});

describe("arrangeWidgets", () => {
	test("no save is the default set, in its order", () => {
		const { all, shown } = arrangeWidgets(null);
		expect(shown).toEqual([...DEFAULT_HOME_WIDGETS]);
		expect(all).toEqual([...HOME_WIDGET_IDS]);
		expect(isDefaultWidgets(null)).toBe(true);
	});

	test("every widget shows by default, the event cards first", () => {
		const { hidden, shown } = arrangeWidgets(null);
		expect(hidden).toEqual([]);
		expect(shown).toEqual([...HOME_WIDGET_IDS]);
		expect(shown.slice(0, 5)).toEqual([
			"boss",
			"santa",
			"season",
			"hunt",
			"advent",
		]);
		expect(shown.slice(0, 5)).toEqual([...HOME_EVENT_WIDGETS]);
	});

	test("a reset goes back to the event cards first", () => {
		expect(arrangeWidgets(resetWidgets(T1)).all.slice(0, 2)).toEqual([
			"boss",
			"santa",
		]);
	});

	test("a player who reordered keeps their order", () => {
		const mine = [...HOME_WIDGET_IDS].reverse();
		expect(arrangeWidgets(saved(mine)).all).toEqual(mine);
	});

	test("a save made before the new top group keeps the Boss fight where it was", () => {
		// The default order of 19 Dec, saved by a player who hid one widget.
		const before = [
			"santa",
			"season",
			"hunt",
			"advent",
			"events",
			"servers",
			"supply",
			"tracked",
			"countdown",
			"friends",
			"drops",
			"farm",
			"boss",
			"guild",
			"titles",
			"news",
			"renown",
		];
		const { all, hidden } = arrangeWidgets(saved(before, ["farm"]));
		expect(all as string[]).toEqual(before.filter((id) => id !== "countdown"));
		expect(hidden).toEqual(["farm"]);
	});

	test("the Season countdown card is gone, also from a save that names it", () => {
		expect(arrangeWidgets(null).all).not.toContain("countdown");
		const layout = saved(
			["events", "countdown", "season", "boss"],
			["countdown"]
		);
		const { all, hidden, shown } = arrangeWidgets(layout);
		expect(all).not.toContain("countdown");
		expect(hidden).toEqual([]);
		expect(shown).toHaveLength(HOME_WIDGET_IDS.length);
		expect(all.indexOf("santa")).toBe(all.indexOf("season") - 1);
		expect(all.indexOf("boss")).toBeGreaterThan(all.indexOf("season"));
		// An edit keeps the retired id in the save, still hidden.
		const next = toggleWidget(layout, "events", T1);
		expect(next.sections[0]?.order).toContain("countdown");
		expect(next.sections[0]?.hidden).toContain("countdown");
	});

	test("a save from before the new cards keeps its order and gains them", () => {
		// The widgets of the first release, the season moved last, two hidden.
		const before = [
			"events",
			"servers",
			"supply",
			"tracked",
			"countdown",
			"friends",
			"drops",
			"farm",
			"boss",
			"guild",
			"titles",
			"news",
			"renown",
			"season",
		];
		const { all, hidden, shown } = arrangeWidgets(
			saved(before, ["farm", "titles"])
		);
		expect((all as string[]).filter((id) => before.includes(id))).toEqual(
			before.filter((id) => id !== "countdown")
		);
		expect(all.slice(-4)).toEqual(["santa", "season", "hunt", "advent"]);
		expect(shown).toContain("santa");
		expect(shown).toContain("hunt");
		expect(shown).toContain("advent");
		expect(hidden).toEqual(["farm", "titles"]);
	});

	test("a saved order and hidden list win over the defaults", () => {
		const layout = saved([...HOME_WIDGET_IDS].reverse(), ["events", "servers"]);
		const { all, shown } = arrangeWidgets(layout);
		expect(all[0]).toBe("renown");
		expect(shown).toContain("farm");
		expect(shown).not.toContain("events");
		expect(isDefaultWidgets(layout)).toBe(false);
	});

	test("a widget the save does not have yet goes to its default spot, shown", () => {
		const older = HOME_WIDGET_IDS.filter((id) => id !== "renown");
		const { all, hidden, shown } = arrangeWidgets(saved(older, ["news"]));
		expect(all.at(-1)).toBe("renown");
		expect(shown).toContain("renown");
		expect(hidden).toEqual(["news"]);
	});

	test("an id this client does not know is kept but not shown", () => {
		const layout = saved(["from-the-future", ...HOME_WIDGET_IDS]);
		expect(arrangeWidgets(layout).all).not.toContain("from-the-future");
		const next = toggleWidget(layout, "farm", T1);
		expect(next.sections[0]?.order[0]).toBe("from-the-future");
	});
});

describe("edits", () => {
	test("toggle hides a widget and shows it again", () => {
		const off = toggleWidget(null, "hunt", T0);
		expect(arrangeWidgets(off).shown).not.toContain("hunt");
		expect(arrangeWidgets(off).hidden).toEqual(["hunt"]);
		const on = toggleWidget(off, "hunt", T1);
		expect(arrangeWidgets(on).shown).toContain("hunt");
		expect(on.updatedAt).toBe(T1.toISOString());
	});

	test("toggling from the default keeps the Boss fight first", () => {
		const off = toggleWidget(null, "farm", T0);
		expect(arrangeWidgets(off).all.slice(0, 5)).toEqual([
			...HOME_EVENT_WIDGETS,
		]);
	});

	test("move puts a widget at an index, up and down", () => {
		const up = moveWidget(null, "advent", 0, T0);
		expect(arrangeWidgets(up).all.slice(0, 2)).toEqual(["advent", "boss"]);
		const down = moveWidget(null, "santa", 2, T0);
		expect(arrangeWidgets(down).all.slice(0, 3)).toEqual([
			"boss",
			"season",
			"santa",
		]);
		expect(arrangeWidgets(down).shown[2]).toBe("santa");
	});

	test("move out of range or onto itself changes nothing", () => {
		expect(moveWidget(null, "boss", 0, T0)).toBeNull();
		expect(moveWidget(null, "boss", 99, T0)).toBeNull();
	});

	test("reset is the default set again, with its own time", () => {
		const reset = resetWidgets(T1);
		expect(reset.sections).toEqual([]);
		expect(isDefaultWidgets(reset)).toBe(true);
		expect(newerLayout(saved(["farm"]), reset)).toBe(reset);
	});

	test("newerLayout takes the later save, or whichever is there", () => {
		const a = saved(["farm"]);
		expect(newerLayout(a, null)).toBe(a);
		expect(newerLayout(undefined, a)).toBe(a);
		expect(newerLayout(null, undefined)).toBeNull();
	});
});
