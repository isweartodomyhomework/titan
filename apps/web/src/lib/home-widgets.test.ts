/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { NavLayout } from "@hype/contracts/nav-layout";

import {
	arrangeWidgets,
	DEFAULT_HOME_WIDGETS,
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

	test("a saved order and hidden list win over the defaults", () => {
		const layout = saved([...HOME_WIDGET_IDS].reverse(), ["events", "servers"]);
		const { all, shown } = arrangeWidgets(layout);
		expect(all[0]).toBe("renown");
		expect(shown).toContain("farm");
		expect(shown).not.toContain("events");
		expect(isDefaultWidgets(layout)).toBe(false);
	});

	test("a widget the save does not have yet keeps its default visibility", () => {
		// Saved before "renown" and "news" existed: they go to their default
		// spot; "renown" is not in the default set, so it stays hidden.
		const older = HOME_WIDGET_IDS.filter((id) => id !== "renown");
		const { all, hidden } = arrangeWidgets(saved(older, ["news"]));
		expect(all.at(-1)).toBe("renown");
		expect(hidden).toContain("renown");
		expect(hidden).toContain("news");
	});

	test("an id this client does not know is kept but not shown", () => {
		const layout = saved(["from-the-future", ...HOME_WIDGET_IDS]);
		expect(arrangeWidgets(layout).all).not.toContain("from-the-future");
		const next = toggleWidget(layout, "farm", T1);
		expect(next.sections[0]?.order[0]).toBe("from-the-future");
	});
});

describe("edits", () => {
	test("toggle shows a default-hidden widget and hides a default one", () => {
		let layout = toggleWidget(null, "farm", T0);
		layout = toggleWidget(layout, "events", T1);
		const { shown } = arrangeWidgets(layout);
		expect(shown).toContain("farm");
		expect(shown).not.toContain("events");
		expect(layout.updatedAt).toBe(T1.toISOString());
	});

	test("move puts a widget at an index, up and down", () => {
		const up = moveWidget(null, "tracked", 0, T0);
		expect(arrangeWidgets(up).all.slice(0, 2)).toEqual(["tracked", "events"]);
		const down = moveWidget(null, "events", 2, T0);
		expect(arrangeWidgets(down).all.slice(0, 3)).toEqual([
			"servers",
			"season",
			"events",
		]);
		expect(arrangeWidgets(down).shown[2]).toBe("events");
	});

	test("move out of range or onto itself changes nothing", () => {
		expect(moveWidget(null, "events", 0, T0)).toBeNull();
		expect(moveWidget(null, "events", 99, T0)).toBeNull();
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
