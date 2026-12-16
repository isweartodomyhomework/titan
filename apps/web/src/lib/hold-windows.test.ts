import { describe, expect, it } from "bun:test";

import { holdWindows, windowsHeld } from "./hold-windows";

describe("hold windows", () => {
	it("holds until the last one lets go, and letting go twice counts once", () => {
		expect(windowsHeld()).toBe(false);
		const first = holdWindows();
		const second = holdWindows();
		first();
		first();
		expect(windowsHeld()).toBe(true);
		second();
		expect(windowsHeld()).toBe(false);
	});
});
