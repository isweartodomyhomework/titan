// The portable launcher (#961): its data folder shows under Logs, and only
// it has the switch for titan-desktop:// links, off until turned on.
import { expect, test } from "@playwright/test";

import { open, watch } from "./helpers";

test("a portable launcher offers the links switch, off by default", async ({
	page,
}) => {
	const problems = watch(page);
	await open(page, "settings", ["portable"]);
	const links = page.getByRole("switch", { name: "Open launcher links" });
	await expect(links).toBeVisible();
	await expect(links).not.toBeChecked();
	await expect(page.getByText("E:\\Titan Launcher\\data\\logs")).toBeVisible();
	await links.click();
	await expect(links).toBeChecked();
	expect(problems).toEqual([]);
});

test("an installed launcher has no links switch", async ({ page }) => {
	await open(page, "settings", []);
	await expect(
		page.getByRole("switch", { name: "Close to tray" })
	).toBeVisible();
	await expect(
		page.getByRole("switch", { name: "Open launcher links" })
	).toHaveCount(0);
});
