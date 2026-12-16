// Downloads page against the browser mock (`?mock=` scenarios in src/lib/mock.ts):
// bulk installs, sections, Cancel all and empty or blocked states.
import { expect, test } from "@playwright/test";

import { open, seriousViolations } from "./helpers";

test.describe("downloads", () => {
	test("sidebar uses Downloads and legacy #content hash still opens it", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const navButton = page.getByRole("button", {
			exact: true,
			name: "Downloads",
		});
		await expect(navButton).toBeVisible();
		await expect(navButton).toHaveAttribute("aria-current", "page");
		await expect(
			page.getByRole("button", { exact: true, name: "Content" })
		).toHaveCount(0);
		await expect(
			page.getByRole("heading", { level: 1, name: "Downloads" })
		).toBeVisible();
	});

	test("Install all is disabled while auto-update runs and never toasts BUSY", async ({
		page,
	}) => {
		// Default mock: auto-update starts installing `core` on launch.
		await open(page, "content");
		const installAll = page.getByRole("button", { name: /^Install all/u });
		const core = page.getByRole("progressbar", { name: /Titan Core/u });
		await expect(core).toBeVisible();
		await expect(installAll).toBeDisabled();
		// The running pack is not counted (only `maps` is left to install).
		await expect(installAll).toHaveText(/Install all \(1\)/u);
		// Progress bars are named (axe aria-progressbar-name).
		expect(await seriousViolations(page)).toEqual([]);

		// Once core is done, Install all starts maps; no "already in progress".
		await expect(core).toBeHidden({ timeout: 20_000 });
		await expect(installAll).toBeEnabled();
		await installAll.click();
		await expect(
			page.getByRole("progressbar", { name: /Titan Maps/u })
		).toBeVisible();
		await expect(installAll).toBeDisabled();
		await expect(page.getByText(/already in progress/u)).toHaveCount(0);
	});

	test("starting a row install disables Install all", async ({ page }) => {
		await open(page, "content", ["no-auto-update"]);
		const installAll = page.getByRole("button", { name: /^Install all/u });
		await expect(installAll).toHaveText(/Install all \(2\)/u);
		await page.getByRole("button", { exact: true, name: "Update" }).click();
		await expect(installAll).toBeDisabled();
		await expect(page.getByText(/already in progress/u)).toHaveCount(0);
	});

	test("Cancel all stops the running pack and the rest of the queue", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const installAll = page.getByRole("button", { name: /^Install all/u });
		await expect(installAll).toHaveText(/Install all \(2\)/u);
		await installAll.click();
		await expect(
			page.getByRole("progressbar", { name: /Titan Core/u })
		).toBeVisible();
		const cancelAll = page.getByRole("button", {
			exact: true,
			name: "Cancel all",
		});
		await cancelAll.click();
		await expect(cancelAll).toBeHidden({ timeout: 10_000 });
		// Titan Maps was queued behind Titan Core and never started.
		await expect(
			page.getByRole("progressbar", { name: /Titan Maps/u })
		).toHaveCount(0);
		await expect(installAll).toBeEnabled();
		await expect(installAll).toHaveText(/Install all \(2\)/u);
	});

	test("packs are grouped in sections, each with its own bulk action", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const titan = page.getByRole("region", { name: "Titan" });
		const maps = page.getByRole("region", { name: "Maps" });
		await expect(titan.getByText("Titan Core")).toBeVisible();
		await expect(maps.getByText("Titan Maps")).toBeVisible();
		await maps
			.getByRole("button", { name: /^Maps: Install all \(1\)$/u })
			.click();
		await expect(
			page.getByRole("progressbar", { name: /Titan Maps/u })
		).toBeVisible();
		await expect(
			maps.getByRole("button", { name: "Maps: cancel all" })
		).toBeVisible();
		// Titan Core was not part of the Maps bulk install.
		await expect(
			page.getByRole("progressbar", { name: /Titan Core/u })
		).toHaveCount(0);
	});

	test("TF2 not found: install actions are disabled", async ({ page }) => {
		await open(page, "content", ["no-tf2", "no-auto-update"]);
		await expect(page.getByRole("alert")).toContainText("TF2 not found");
		await expect(
			page.getByRole("button", { name: /^Install all/u })
		).toBeDisabled();
		await expect(
			page.getByRole("button", { exact: true, name: "Update" })
		).toBeDisabled();
		await expect(
			page.getByRole("button", { exact: true, name: "Install" })
		).toBeDisabled();
		for (const verify of await page
			.getByRole("button", { name: "Verify files" })
			.all()) {
			await expect(verify).toBeDisabled();
		}
	});

	test("no packs: an empty state, not a blank list", async ({ page }) => {
		await open(page, "content", ["no-packs", "no-auto-update"]);
		await expect(page.getByText(/^No content packs yet\./u)).toBeVisible({
			timeout: 15_000,
		});
		await expect(page.getByText("No packs yet")).toBeVisible();
		await expect(page.getByRole("alert")).toHaveCount(0);
	});

	test("grid is the default and list view is kept after a reload", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const card = page.locator(".ln-pack").first();
		await expect(card).toHaveAttribute("data-view", "grid");
		const list = page.getByRole("button", { name: "List view" });
		await list.click();
		await expect(list).toHaveAttribute("aria-pressed", "true");
		await expect(card).toHaveAttribute("data-view", "list");
		await page.reload();
		await expect(page.locator(".ln-pack").first()).toHaveAttribute(
			"data-view",
			"list"
		);
	});

	test("a pack's details show its pictures, figures and actions", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		await page.getByRole("button", { name: "Titan Core: details" }).click();
		const dialog = page.getByRole("dialog", { name: "Titan Core" });
		await expect(dialog).toBeVisible();
		await expect(
			dialog.getByRole("img", { name: "Titan Core, screenshot 1 of 4" })
		).toBeVisible();
		await dialog.getByRole("button", { name: "Screenshot 3" }).click();
		await expect(
			dialog.getByRole("img", { name: "Titan Core, screenshot 3 of 4" })
		).toBeVisible();
		await expect(dialog.getByText(/827 files/u)).toBeVisible();
		await expect(
			dialog.getByRole("button", { exact: true, name: "Update" })
		).toBeEnabled();
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();
	});

	test("HUDs and extras open their links in the browser", async ({ page }) => {
		await open(page, "content", ["no-auto-update"]);
		const extras = page.getByRole("region", { name: "HUDs and extras" });
		await expect(extras.getByText("Enhanced MvM Upgrade HUD")).toBeVisible();
		await page.evaluate(() => {
			const opened: string[] = [];
			Object.assign(window, { opened });
			window.open = (url) => {
				opened.push(String(url));
				return null;
			};
		});
		await extras.getByRole("button", { name: "mysthud2: Website" }).click();
		await expect
			.poll(() =>
				page.evaluate(() => (window as unknown as { opened: string[] }).opened)
			)
			.toEqual(["https://mysthud2.titan.tf"]);
	});
});
