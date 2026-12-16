// The We Are Titan picture pack: it goes to the Pictures folder, so it
// installs without TF2 (src-tauri/src/content/pictures.rs, mocked in
// src/lib/mock-packs.ts).
import { expect, test } from "@playwright/test";

import { open, seriousViolations } from "./helpers";

const SAVED_TO =
	"Saved to /home/player/Pictures/We Are Titan. Nothing goes into TF2.";

test.describe("We Are Titan pictures", () => {
	test("installs without TF2 and opens its folder", async ({ page }) => {
		await open(page, "content", ["pictures", "no-tf2", "no-auto-update"]);
		const section = page.getByRole("region", { name: "Pictures and brand" });
		// TF2 packs wait for TF2; the picture pack does not.
		await expect(
			page.getByRole("button", { name: "Titan Maps: install" })
		).toBeDisabled();
		await section
			.getByRole("button", { name: "We Are Titan: install" })
			.click();
		await expect(section.getByText("Installed", { exact: true })).toBeVisible({
			timeout: 20_000,
		});
		expect(await seriousViolations(page)).toEqual([]);
		await section
			.getByRole("button", { name: "We Are Titan: details" })
			.click();
		await expect(page.getByText(SAVED_TO)).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Open folder" })
		).toBeEnabled();
	});

	test("its page shows the community's pictures", async ({ page }) => {
		await open(page, "downloads/weare-titan", ["pictures", "no-auto-update"]);
		await expect(
			page.getByRole("img", { name: /^We Are Titan, 1 of \d+$/u })
		).toBeVisible();
		await expect(page.getByText(SAVED_TO)).toBeVisible();
	});

	test("uninstalling keeps the player's own pictures", async ({ page }) => {
		await open(page, "content", ["pictures", "no-auto-update"]);
		await page.getByRole("button", { name: "We Are Titan: install" }).click();
		await page
			.getByRole("button", { name: "We Are Titan: more" })
			.click({ timeout: 20_000 });
		await page.getByRole("menuitem", { name: "Uninstall" }).click();
		await expect(page.getByRole("alertdialog")).toContainText(
			"Removes the pack's pictures from /home/player/Pictures/We Are Titan. Pictures you added there stay."
		);
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Uninstall" })
			.click();
		await expect(page.getByRole("alertdialog")).toHaveCount(0);
		await expect(
			page.getByRole("button", { name: "We Are Titan: install" })
		).toBeVisible();
	});
});
