// The streak fire burns in every browser (#655): with WebGL, without it, and
// after the browser took it away. Each fire in the tiers dialog has to be a
// moving flame in its tier's colour; the CSS stand-in must not show.
import { expect, type Page, test } from "@playwright/test";

import { openSession } from "./helpers";

interface Fire {
	/** Opaque pixels of the canvas, 0 to 1. */
	filled: number;
	mode: string | null;
	picture: string;
	plain: boolean;
}

const readFires = (page: Page): Promise<Fire[]> =>
	page.getByRole("dialog", { name: "Streak fire" }).evaluate((dialog) =>
		[...dialog.querySelectorAll(".streak-fire")].map((box) => {
			const canvas = box.querySelector("canvas");
			const pixels = canvas
				?.getContext("2d")
				?.getImageData(0, 0, canvas.width, canvas.height).data;
			let filled = 0;
			for (let i = 3; i < (pixels?.length ?? 0); i += 4) {
				filled += (pixels?.[i] ?? 0) > 128 ? 1 : 0;
			}
			return {
				filled: filled / ((pixels?.length ?? 4) / 4),
				mode: box.getAttribute("data-fire"),
				picture: canvas?.toDataURL() ?? "",
				plain: box.hasAttribute("data-plain"),
			};
		})
	);

async function openTiers(page: Page) {
	// Tall enough for all the fires: those scrolled out of sight stand still.
	await page.setViewportSize({ height: 1400, width: 1440 });
	// The item-found window would open on top.
	await page.route("**/api/inventory/found", (route) =>
		route.fulfill({ json: { items: [] } })
	);
	await page.goto("/dailies");
	await page.getByRole("button", { name: /Show the streak tiers/ }).click();
	await expect(page.getByRole("dialog", { name: "Streak fire" })).toBeVisible();
}

/** Every fire the dialog shows is a flame of real size that keeps moving. */
async function expectBurning(page: Page, mode: "cpu" | "gpu") {
	await expect
		.poll(
			async () =>
				(await readFires(page)).filter(
					(fire) => fire.mode === mode && fire.filled > 0.12 && !fire.plain
				).length
		)
		.toBeGreaterThanOrEqual(25);
	const before = await readFires(page);
	await page.waitForTimeout(500);
	const after = await readFires(page);
	const still = after.filter((fire, i) => fire.picture === before[i]?.picture);
	expect(still).toHaveLength(0);
}

test("streak fire burns without WebGL", async ({ browser }) => {
	const { page } = await openSession(browser, "user");
	await page.addInitScript(() => {
		const original = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (
			this: HTMLCanvasElement,
			kind: string,
			...rest: unknown[]
		) {
			return kind.startsWith("webgl")
				? null
				: Reflect.apply(original, this, [kind, ...rest]);
		} as typeof original;
	});
	await openTiers(page);
	await expectBurning(page, "cpu");
});

test("streak fire keeps burning when the browser takes WebGL away and gives it back", async ({
	browser,
}) => {
	const { page } = await openSession(browser, "user");
	await page.addInitScript(() => {
		const original = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (
			this: HTMLCanvasElement,
			kind: string,
			...rest: unknown[]
		) {
			const context = Reflect.apply(original, this, [kind, ...rest]);
			if (kind === "webgl" && context) {
				(window as unknown as { fireGl: unknown }).fireGl ??= context;
			}
			return context;
		} as typeof original;
	});
	await openTiers(page);
	await expectBurning(page, "gpu");
	const lose = (call: "loseContext" | "restoreContext") =>
		page.evaluate((name) => {
			const store = window as unknown as {
				fireGl: WebGLRenderingContext;
				fireLoss?: WEBGL_lose_context | null;
			};
			store.fireLoss ??= store.fireGl.getExtension("WEBGL_lose_context");
			store.fireLoss?.[name]();
		}, call);
	await lose("loseContext");
	await expectBurning(page, "cpu");
	await lose("restoreContext");
	await expectBurning(page, "gpu");
});
