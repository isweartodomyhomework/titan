/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	flyoutLeft,
	flyoutStep,
	flyoutTop,
	isFlyoutEnterKey,
	RAIL_OPEN_REM,
} from "./nav-flyout-model";

describe("flyoutStep (#893 keyboard)", () => {
	test("arrows move through the links and wrap at the ends", () => {
		expect(flyoutStep("ArrowDown", -1, 4)).toBe(0);
		expect(flyoutStep("ArrowDown", 0, 4)).toBe(1);
		expect(flyoutStep("ArrowDown", 3, 4)).toBe(0);
		expect(flyoutStep("ArrowUp", 2, 4)).toBe(1);
		expect(flyoutStep("ArrowUp", 0, 4)).toBe(3);
		expect(flyoutStep("ArrowUp", -1, 4)).toBe(3);
	});

	test("Home and End go to the first and last link", () => {
		expect(flyoutStep("Home", 2, 4)).toBe(0);
		expect(flyoutStep("End", 0, 4)).toBe(3);
	});

	test("Esc and ArrowLeft close it", () => {
		expect(flyoutStep("Escape", 1, 4)).toBe("close");
		expect(flyoutStep("ArrowLeft", 1, 4)).toBe("close");
		expect(flyoutStep("Escape", -1, 0)).toBe("close");
	});

	test("other keys are left alone", () => {
		expect(flyoutStep("Tab", 1, 4)).toBeNull();
		expect(flyoutStep("a", 1, 4)).toBeNull();
		expect(flyoutStep("ArrowDown", -1, 0)).toBeNull();
	});

	test("ArrowRight and ArrowDown on a row open its flyout", () => {
		expect(isFlyoutEnterKey("ArrowRight")).toBe(true);
		expect(isFlyoutEnterKey("ArrowDown")).toBe(true);
		expect(isFlyoutEnterKey("ArrowUp")).toBe(false);
		expect(isFlyoutEnterKey("Enter")).toBe(false);
	});
});

describe("flyout placement", () => {
	test("sits level with its row while it fits", () => {
		expect(flyoutTop(200, 300, 900)).toBe(200);
	});

	test("moves up to stay inside the window", () => {
		expect(flyoutTop(800, 300, 900)).toBe(592);
	});

	test("never goes above the top edge, even when taller than the window", () => {
		expect(flyoutTop(100, 1200, 900)).toBe(8);
	});

	test("opens just past the open rail", () => {
		expect(flyoutLeft({ pad: 16, railLeft: 0, rem: 16 })).toBe(
			16 + RAIL_OPEN_REM * 16 + 8
		);
		// The rail docked beside the page starts further in.
		expect(flyoutLeft({ pad: 16, railLeft: 400, rem: 16 })).toBe(
			400 + 16 + RAIL_OPEN_REM * 16 + 8
		);
	});

	test("the quiet look's rail opens it past its own edge", () => {
		expect(flyoutLeft({ pad: 16, quietRight: 208, railLeft: 0, rem: 16 })).toBe(
			216
		);
	});
});
