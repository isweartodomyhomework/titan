import { describe, expect, test } from "bun:test";

import { ACCOUNT_MENU_HREFS } from "./account-menu";
import { menuFootLinks, SITE_FOOTER_COLUMNS } from "./site-links";

describe("the old site footer's links (#759)", () => {
	const inMenus = ACCOUNT_MENU_HREFS.flatMap((menu) => menu.hrefs);
	const atFoot = menuFootLinks.map((link) => link.href);

	test("each opens from the account menu: a submenu or its foot", () => {
		const footer = SITE_FOOTER_COLUMNS.flatMap((column) => column.hrefs);
		const lost = footer.filter(
			(href) => !(inMenus.includes(href) || atFoot.includes(href))
		);
		expect(lost).toEqual([]);
	});

	test("the foot repeats no submenu row", () => {
		expect(atFoot.filter((href) => inMenus.includes(href))).toEqual([]);
		expect(atFoot).toContain("/updates");
		expect(atFoot).toContain("/downloads");
	});
});
