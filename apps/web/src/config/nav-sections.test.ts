import { describe, expect, test } from "bun:test";

import { NAV_SECTIONS, sectionHeadings } from "./nav-sections";

const DEFAULT = NAV_SECTIONS.flatMap((section) => section.hrefs);

describe("section names in the sidebar", () => {
	test("the default order shows every section once", () => {
		const headings = sectionHeadings(DEFAULT);
		expect([...headings.values()]).toEqual([
			"Social",
			"Play",
			"Items",
			"Create",
		]);
		expect(headings.get(0)).toBe("Social");
		expect(headings.get(3)).toBe("Play");
	});

	test("hidden rows and moves inside a section keep the names", () => {
		const order = DEFAULT.filter((href) => href !== "/chat");
		order.splice(order.indexOf("/maps"), 1);
		order.splice(order.indexOf("/events"), 0, "/maps");
		const headings = sectionHeadings(order);
		expect(headings.size).toBe(4);
		expect(headings.get(2)).toBe("Play");
	});

	test("whole sections can move", () => {
		const create = ["/workshop", "/sfm", "/downloads"];
		const order = [
			...create,
			...DEFAULT.filter((href) => !create.includes(href)),
		];
		expect(sectionHeadings(order).get(0)).toBe("Create");
		expect(sectionHeadings(order).size).toBe(4);
	});

	test("a row moved into another section: one list, no names", () => {
		const order = ["/shop", ...DEFAULT.filter((href) => href !== "/shop")];
		expect(sectionHeadings(order).size).toBe(0);
		expect(sectionHeadings([...DEFAULT, "/forum"]).size).toBe(0);
	});

	test("every row is in one section only", () => {
		expect(new Set(DEFAULT).size).toBe(DEFAULT.length);
	});
});
