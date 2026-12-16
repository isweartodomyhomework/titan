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
		const section = page.getByRole("region", { name: "Pictures" });
		await expect(section.getByText(SAVED_TO)).toBeVisible();
		// TF2 packs wait for TF2; the picture pack does not.
		await expect(
			page.getByRole("region", { name: "Maps" }).getByRole("button", {
				exact: true,
				name: "Install",
			})
		).toBeDisabled();
		await expect(
			page.getByRole("button", { name: /^Install all/u })
		).toHaveText(/Install all \(1\)/u);
		await section.getByRole("button", { exact: true, name: "Install" }).click();
		await expect(section.getByText("Up to date")).toBeVisible({
			timeout: 20_000,
		});
		await expect(
			section.getByRole("button", { name: "Open folder" })
		).toBeEnabled();
		expect(await seriousViolations(page)).toEqual([]);
	});

	test("its card shows the community's pictures", async ({ page }) => {
		await open(page, "content", ["pictures", "no-auto-update"]);
		await page.getByRole("button", { name: "We Are Titan: details" }).click();
		const dialog = page.getByRole("dialog");
		await expect(
			dialog.getByRole("img", { name: /^We Are Titan, screenshot 1 of \d+$/u })
		).toBeVisible();
		await expect(dialog.getByText(SAVED_TO)).toBeVisible();
	});

	test("uninstalling keeps the player's own pictures", async ({ page }) => {
		await open(page, "content", ["pictures", "no-auto-update"]);
		const section = page.getByRole("region", { name: "Pictures" });
		await section.getByRole("button", { exact: true, name: "Install" }).click();
		await section.getByRole("button", { name: "Uninstall" }).click({
			timeout: 20_000,
		});
		await expect(page.getByRole("alertdialog")).toContainText(
			"Removes the pack's pictures from /home/player/Pictures/We Are Titan. Pictures you added there stay."
		);
	});
});
