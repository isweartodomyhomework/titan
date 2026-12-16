// The Home page (issue #570) against the browser mock: the first page on
// start, the busiest server with a free seat, Update all, the account card
// signed in and out, the release notes and the header pictures.
import { expect, test } from "@playwright/test";

import { open, seriousViolations, watch } from "./helpers";

test.describe("home", () => {
	test("opens first, at the top of the sidebar", async ({ page }) => {
		await page.goto("/?mock=no-auto-update");
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("Home");
		const nav = page.getByRole("navigation", { name: "Pages" });
		await expect(nav.getByRole("button").first()).toHaveText("Home");
		await expect(nav.getByRole("button", { name: "Home" })).toHaveAttribute(
			"aria-current",
			"page"
		);
	});

	test("play: the busiest server with a free seat is the one to join", async ({
		page,
	}) => {
		const problems = watch(page);
		await open(page, "home", ["no-auto-update"]);
		await expect(page.getByText("Ready to play")).toBeVisible();
		await expect(
			page.getByText(
				"Titan SEA #4 — Chill Zone is the busiest server with a free seat: 21/32 on 2Fort."
			)
		).toBeVisible();
		await page.getByRole("button", { name: "Join best server" }).click();
		const servers = page.getByRole("region", { name: "Servers" });
		await expect(servers.getByText("49 playing")).toBeVisible();
		// The full MvM server is listed as full; the best server skips it.
		await expect(
			servers.getByRole("button", {
				name: "Full: connect to Titan SEA #1 — MvM",
			})
		).toBeVisible();
		await servers.getByRole("button", { name: "All servers" }).click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText("Servers");
		expect(problems).toEqual([]);
	});

	test("without TF2 it leads to Settings", async ({ page }) => {
		await open(page, "home", ["no-auto-update", "no-tf2"]);
		await expect(page.getByText("TF2 not found").first()).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Join best server" })
		).toHaveCount(0);
		await page.getByRole("button", { name: "Open Settings" }).click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Settings"
		);
	});

	test("Update all updates the packs with an update waiting", async ({
		page,
	}) => {
		await open(page, "home", ["no-auto-update"]);
		const downloads = page.getByRole("region", { name: "Downloads" });
		await expect(
			downloads.getByText("1 pack has an update waiting.")
		).toBeVisible();
		await downloads.getByRole("button", { name: "Update all (1)" }).click();
		await expect(
			downloads.getByText("Everything you installed is up to date.")
		).toBeVisible({ timeout: 15_000 });
		await expect(
			downloads.getByRole("button", { name: "Update all (0)" })
		).toBeDisabled();
	});

	test("the account card: sign in, or level, balances and notifications", async ({
		page,
	}) => {
		await open(page, "home", ["no-auto-update"]);
		const card = page.getByRole("region", { name: "Account" });
		await expect(
			card.getByRole("button", { name: "Sign in with titan" })
		).toBeVisible();

		await open(page, "home", ["no-auto-update", "signed-in"]);
		await expect(card.getByText("Heavy Weapons Guy")).toBeVisible();
		await expect(card.getByText("Credits", { exact: true })).toBeVisible();
		await expect(card.getByText(/unread notification/u)).toBeVisible();
	});

	test("what's new shows the release notes", async ({ page }) => {
		await open(page, "home", ["no-auto-update"]);
		const news = page.getByRole("region", { name: "What's new" });
		await expect(
			news.getByText(/^Titan Desktop \d+\.\d+\.\d+$/u)
		).toBeVisible();
		expect(await news.getByRole("listitem").count()).toBeGreaterThan(0);
	});

	test("the header pictures can be paused", async ({ page }) => {
		await open(page, "home", ["no-auto-update"]);
		const pause = page.getByRole("button", { name: "Pause pictures" });
		await expect(pause).toHaveAttribute("aria-pressed", "false");
		await pause.click();
		await expect(pause).toHaveAttribute("aria-pressed", "true");
		// One picture is described at a time; the others are hidden.
		await expect(page.locator("section img:not([aria-hidden])")).toHaveCount(1);
	});

	test("signed in and out: no serious axe violations", async ({ page }) => {
		for (const mocks of [["no-auto-update"], ["no-auto-update", "signed-in"]]) {
			await open(page, "home", mocks);
			await page.waitForLoadState("networkidle");
			expect(await seriousViolations(page)).toEqual([]);
		}
	});
});
