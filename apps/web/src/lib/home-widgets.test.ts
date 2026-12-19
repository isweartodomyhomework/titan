/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { NavLayout } from "@hype/contracts/nav-layout";

import {
	arrangeWidgets,
	DEFAULT_HOME_WIDGETS,
	HOME_WIDGET_IDS,
	HOME_WIDGETS_SECTION,
	type HomeWidgetId,
	isDefaultWidgets,
	moveWidget,
	newerLayout,
	panelOrder,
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

	test("every widget shows by default, Secret Santa and the season first", () => {
		const { hidden, shown } = arrangeWidgets(null);
		expect(hidden).toEqual([]);
		expect(shown).toEqual([...HOME_WIDGET_IDS]);
		expect(shown.slice(0, 4)).toEqual(["santa", "season", "hunt", "advent"]);
	});

	test("a save from before the new cards keeps its order and gains them", () => {
		// The 14 widgets of the first release, the season moved last, two hidden.
		const before: HomeWidgetId[] = [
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
		expect(all.filter((id) => before.includes(id))).toEqual(before);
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

	test("move puts a widget at an index, up and down", () => {
		const up = moveWidget(null, "advent", 0, T0);
		expect(arrangeWidgets(up).all.slice(0, 2)).toEqual(["advent", "santa"]);
		const down = moveWidget(null, "santa", 2, T0);
		expect(arrangeWidgets(down).all.slice(0, 3)).toEqual([
			"season",
			"hunt",
			"santa",
		]);
		expect(arrangeWidgets(down).shown[2]).toBe("santa");
	});

	test("move out of range or onto itself changes nothing", () => {
		expect(moveWidget(null, "santa", 0, T0)).toBeNull();
		expect(moveWidget(null, "santa", 99, T0)).toBeNull();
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

describe("panelOrder", () => {
	const { shown } = arrangeWidgets(null);

	test("while a legend is awake, the Boss fight card goes first", () => {
		const order = panelOrder(null, shown, true);
		expect(order[0]).toBe("boss");
		expect(order.filter((id) => id !== "boss")).toEqual(
			shown.filter((id) => id !== "boss")
		);
		expect(order).toHaveLength(shown.length);
	});

	test("with no legend awake, the order is the saved one", () => {
		expect(panelOrder(null, shown, false)).toEqual(shown);
	});

	test("after a reset the awake legend goes first again", () => {
		expect(panelOrder(resetWidgets(T1), shown, true)[0]).toBe("boss");
	});

	test("a player who arranged the panel keeps their order", () => {
		const layout = saved([...HOME_WIDGET_IDS]);
		const mine = arrangeWidgets(layout).shown;
		expect(panelOrder(layout, mine, true)).toEqual(mine);
	});

	test("a hidden Boss fight card stays hidden", () => {
		const layout = toggleWidget(null, "boss", T0);
		const mine = arrangeWidgets(layout).shown;
		expect(panelOrder(layout, mine, true)).not.toContain("boss");
		const noBoss = shown.filter((id) => id !== "boss");
		expect(panelOrder(null, noBoss, true)).toEqual(noBoss);
	});
});
