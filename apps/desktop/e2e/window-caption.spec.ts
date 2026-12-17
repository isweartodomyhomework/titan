// The window caption (src/components/title-bar.tsx, src-tauri/src/window_chrome.rs)
// against the browser mock: Linux keeps its system title bar; on Windows and
// macOS pages run up behind the window buttons under the veil (#710).
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

async function open(page: Page, hash: string, mocks: string[]) {
	await page.goto(`/?mock=${[...mocks, "no-auto-update"].join(",")}#${hash}`);
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** The top of an element, in the window. */
async function topOf(page: Page, selector: string) {
	const box = await page.locator(selector).first().boundingBox();
	return box?.y ?? Number.NaN;
}

test.describe("window caption", () => {
	test("Linux keeps its system title bar: no drawn buttons", async ({
		page,
	}) => {
		await open(page, "content", []);
		await expect(page.getByRole("button", { name: "Minimise" })).toHaveCount(0);
		await expect(page.locator("[data-slot='window-caption']")).toHaveCount(0);
	});

	// #710: no strip, as in Backstage and Ground. The page runs up to the top
	// of the window, under the buttons, with only the page's blur behind them.
	for (const id of ["content", "settings"] as const) {
		test(`Windows: ${id} runs up behind the window buttons`, async ({
			page,
		}) => {
			await open(page, id, ["no-auto-update", "caption-custom"]);
			const caption = page.locator("[data-slot='window-caption']");
			await expect(caption).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
			await expect(caption).toHaveCSS("position", "absolute");
			expect(await topOf(page, "[data-slot='page-body']:visible")).toBe(0);
			expect(await topOf(page, "[data-slot='page-veil']:visible")).toBe(0);
			for (const name of ["Minimise", "Maximise", "Close"]) {
				await expect(page.getByRole("button", { name })).toHaveCSS(
					"background-color",
					"rgba(0, 0, 0, 0)"
				);
			}
			// The content starts below the buttons and slides under them.
			const veilBottom = await page
				.locator("[data-slot='page-veil']:visible")
				.evaluate((el) => el.getBoundingClientRect().bottom);
			expect(veilBottom).toBeGreaterThan(32);
			const first = page.locator("[data-slot='page-body']:visible > *").first();
			expect((await first.boundingBox())?.y ?? 0).toBeGreaterThanOrEqual(32);
			await page
				.locator("[data-slot='page-body']:visible")
				.evaluate((el) => el.scrollTo(0, 200));
			const under = await page.evaluate(() => {
				const close = document
					.querySelector("[aria-label='Close']")
					?.getBoundingClientRect();
				if (!close) {
					return false;
				}
				// Under the button, the page is painted (it isn't a strip).
				const stack = document.elementsFromPoint(
					close.x - 80,
					close.y + close.height / 2
				);
				return stack.some((el) => el.closest("[data-slot='page-body']"));
			});
			expect(under).toBe(true);
		});
	}

	test("Windows 11: a hover on Maximise opens the snap layouts", async ({
		page,
	}) => {
		await open(page, "content", ["no-auto-update", "caption-custom"]);
		const root = page.locator("html");
		await page.getByRole("button", { name: "Minimise" }).hover();
		await page.waitForTimeout(800);
		await expect(root).not.toHaveAttribute("data-mock-snap", "shown");
		await page.getByRole("button", { name: "Maximise" }).hover();
		await expect(root).toHaveAttribute("data-mock-snap", "shown");
	});

	test("macOS: the top of the page drags the window, under no strip", async ({
		page,
	}) => {
		await open(page, "settings", ["no-auto-update", "caption-overlay"]);
		await expect(page.getByRole("button", { name: "Minimise" })).toHaveCount(0);
		const drag = page.locator("[data-slot='window-caption']");
		await expect(drag).toHaveAttribute("data-tauri-drag-region");
		await expect(drag).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
		expect(await topOf(page, "[data-slot='page-body']:visible")).toBe(0);
		expect(await topOf(page, "h1")).toBeGreaterThanOrEqual(32);
	});

	test("Windows draws its buttons over the page", async ({ page }) => {
		await open(page, "content", ["caption-custom"]);
		await expect(page.getByRole("button", { name: "Minimise" })).toBeVisible();
		await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
		await page.getByRole("button", { name: "Maximise" }).click();
		await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
		const close = page.getByRole("button", { name: "Close" });
		await close.hover();
		// Windows 10's close red, #E81123 (design spec).
		await expect(close).toHaveCSS("background-color", "rgb(232, 17, 35)");
	});
});
