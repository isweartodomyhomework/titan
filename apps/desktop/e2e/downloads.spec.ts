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

	test("a section can be installed while auto-update runs, with no BUSY toast", async ({
		page,
	}) => {
		// Default mock: auto-update starts installing `core` on launch.
		await open(page, "content");
		const core = page.getByRole("progressbar", { name: /Titan Core/u });
		await expect(core).toBeVisible();
		// The running pack is not offered again.
		await expect(page.getByRole("button", { name: /^Titan: /u })).toHaveCount(
			0
		);
		// Progress bars are named (axe aria-progressbar-name).
		expect(await seriousViolations(page)).toEqual([]);
		await page.getByRole("button", { name: "Maps: Install all (1)" }).click();
		await expect(
			page.getByRole("progressbar", { name: /Titan Maps/u })
		).toBeVisible();
		await expect(page.getByText("Installing 2 packs")).toBeVisible();
		await expect(page.getByText(/already in progress/u)).toHaveCount(0);
	});

	test("Cancel all stops the running pack and the rest of the queue", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		await page.getByRole("button", { name: "Titan: Update all (1)" }).click();
		await page.getByRole("button", { name: "Maps: Install all (1)" }).click();
		await expect(
			page.getByRole("progressbar", { name: /Titan Core/u })
		).toBeVisible();
		await expect(
			page.getByRole("progressbar", { name: "Titan Maps: Waiting" })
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
		await expect(
			page.getByRole("button", { name: "Titan: Update all (1)" })
		).toBeEnabled();
		await expect(
			page.getByRole("button", { name: "Maps: Install all (1)" })
		).toBeEnabled();
	});

	test("a waiting pack leaves the queue by its own Cancel", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		await page.getByRole("button", { name: "Titan: Update all (1)" }).click();
		await page.getByRole("button", { name: "Maps: Install all (1)" }).click();
		await page.getByRole("button", { name: "Titan Maps: cancel" }).click();
		await expect(
			page.getByRole("button", { name: "Titan Maps: install" })
		).toBeVisible();
		await expect(
			page.getByRole("progressbar", { name: /Titan Core/u })
		).toBeVisible();
	});

	test("packs are grouped in sections, each with its own bulk action", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const titan = page.getByRole("region", { exact: true, name: "Titan" });
		const maps = page.getByRole("region", { exact: true, name: "Maps" });
		const modes = page.getByRole("region", { name: "Game modes" });
		await expect(titan.getByText("Titan Core")).toBeVisible();
		await expect(maps.getByText("Titan Maps")).toBeVisible();
		await expect(modes.getByText("All installed")).toBeVisible();
		await maps.getByRole("button", { name: "Maps: Install all (1)" }).click();
		await expect(
			page.getByRole("progressbar", { name: /Titan Maps/u })
		).toBeVisible();
		// Titan Core was not part of the Maps bulk install.
		await expect(
			page.getByRole("progressbar", { name: /Titan Core/u })
		).toHaveCount(0);
	});

	test("TF2 not found: install actions are disabled", async ({ page }) => {
		await open(page, "content", ["no-tf2", "no-auto-update"]);
		await expect(page.getByRole("alert")).toContainText("TF2 not found");
		for (const name of [
			"Maps: Install all (1)",
			"Titan Core: update",
			"Titan Maps: install",
		]) {
			await expect(page.getByRole("button", { name })).toBeDisabled();
		}
		await page.getByRole("button", { name: "Titan Core: details" }).click();
		for (const name of ["Verify files", "Repair", "Update"]) {
			await expect(page.getByRole("button", { name })).toBeDisabled();
		}
	});

	test("no packs: an empty state, not a blank list", async ({ page }) => {
		await open(page, "content", ["no-packs", "no-auto-update"]);
		await expect(page.getByText(/^No content packs yet\./u)).toBeVisible({
			timeout: 15_000,
		});
		await expect(page.getByRole("alert")).toHaveCount(0);
	});

	test("grid is the default; list and compact are kept after a reload", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const card = page.locator(".ln-pack").first();
		await expect(card).toHaveAttribute("data-view", "grid");
		for (const view of ["List", "Compact"]) {
			const button = page.getByRole("button", { name: `${view} view` });
			await button.click();
			await expect(button).toHaveAttribute("aria-pressed", "true");
			await expect(card).toHaveAttribute("data-view", view.toLowerCase());
			expect(await seriousViolations(page)).toEqual([]);
			await page.reload();
			await expect(card).toHaveAttribute("data-view", view.toLowerCase());
		}
	});

	test("search keeps the packs and extras that match", async ({ page }) => {
		await open(page, "content", ["no-auto-update"]);
		const search = page.getByRole("searchbox", { name: "Search packs" });
		await search.fill("hud");
		await expect(page.getByText("Enhanced MvM Upgrade HUD")).toBeVisible();
		await expect(page.getByText("Titan Core")).toHaveCount(0);
		await search.fill("zzz");
		await expect(page.getByText('Nothing here is called "zzz".')).toBeVisible();
	});

	test("a pack's page shows its pictures, figures and actions, and Back returns to the same place", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update"]);
		const list = page.locator("[data-slot='page-body']");
		const search = page.getByRole("searchbox", { name: "Search packs" });
		await search.fill("titan");
		await list.evaluate((el) => el.scrollTo(0, 120));
		await page.getByRole("button", { name: "Titan Core: update" }).hover();
		const scrolled = await list.evaluate((el) => el.scrollTop);
		expect(scrolled).toBeGreaterThan(0);
		await page.getByRole("button", { name: "Titan Core: details" }).click();
		const title = page.getByRole("heading", { level: 1 });
		await expect(title).toHaveText("Titan Core");
		await expect(
			page.getByRole("img", { name: "Titan Core, 1 of 4" })
		).toBeVisible();
		await expect(page.getByText("827", { exact: true })).toBeVisible();
		await expect(
			page.getByRole("button", { exact: true, name: "Update" })
		).toBeEnabled();
		expect(await seriousViolations(page)).toEqual([]);
		await page
			.getByRole("main")
			.getByRole("button", { exact: true, name: "Downloads" })
			.click();
		await expect(title).toHaveText("Downloads");
		await expect(search).toHaveValue("titan");
		expect(await list.evaluate((el) => el.scrollTop)).toBe(scrolled);
	});

	test("HUDs and mods open their links in the browser", async ({ page }) => {
		await open(page, "content", ["no-auto-update"]);
		const extras = page.getByRole("region", { name: "HUDs and mods" });
		await expect(extras.getByText("Enhanced MvM Upgrade HUD")).toBeVisible();
		await page.evaluate(() => {
			const opened: string[] = [];
			Object.assign(window, { opened });
			window.open = (url) => {
				opened.push(String(url));
				return null;
			};
		});
		await extras.getByRole("button", { name: "mysthud2: details" }).click();
		await page.getByRole("button", { name: "mysthud2: Website" }).click();
		await expect
			.poll(() =>
				page.evaluate(() => (window as unknown as { opened: string[] }).opened)
			)
			.toEqual(["https://mysthud2.titan.tf"]);
	});
});
