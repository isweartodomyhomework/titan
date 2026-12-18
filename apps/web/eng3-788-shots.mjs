// #788 proof on a local copy of the live commit (seeded demo users only).
import { chromium } from "@playwright/test";
const [base, out, userState, user2State] = process.argv.slice(2);
const VIEWS = {
	desktop: { viewport: { width: 1440, height: 900 } },
	phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const log = {};
const browser = await chromium.launch();
async function ctxFor(view, theme, state) {
	const ctx = await browser.newContext({ ...VIEWS[view], colorScheme: theme, storageState: state });
	await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
	return ctx;
}
async function settle(page) {
	await page.waitForTimeout(1200);
	for (let i = 0; i < 4; i++) {
		const btn = page.getByRole("dialog").getByRole("button", { name: /^(Next|Done|Close|Got it|OK)$/i }).last();
		if (!(await btn.isVisible().catch(() => false))) break;
		await btn.click();
		await page.waitForTimeout(400);
	}
	if (await page.getByText("You earned a reward", { exact: false }).isVisible().catch(() => false)) {
		await page.keyboard.press("Escape");
		await page.waitForTimeout(300);
	}
}
const shot = (page, name) => page.screenshot({ path: `${out}/788-${name}.png` });
for (const view of ["desktop", "phone"]) {
	for (const theme of ["light", "dark"]) {
		const tag = `${view}-${theme}`;
		const ctx = await ctxFor(view, theme, userState);
		const page = await ctx.newPage();
		await page.goto(`${base}/guilds/OWL`, { waitUntil: "networkidle" });
		await settle(page);
		const box = page.locator('[aria-placeholder^="Write to your guild"], [data-placeholder^="Write to your guild"], [placeholder^="Write to your guild"]').first();
		await box.evaluate((el) => el.scrollIntoView({ block: "center" }));
		await page.waitForTimeout(500);
		const opts = page.getByTestId("post-options");
		log[`${tag}-rest-optionsVisible`] = await opts.isVisible();
				await shot(page, `${tag}-1-rest`);
		await box.click();
		await page.waitForTimeout(400);
		log[`${tag}-focus-optionsVisible`] = await opts.isVisible();
		await shot(page, `${tag}-2-focused`);
		await opts.click();
		await page.waitForTimeout(600);
		const panel = view === "desktop" ? page.getByTestId("post-options-panel") : page.getByRole("dialog");
		log[`${tag}-panel`] = await panel.isVisible();
		if (view === "phone") {
			const b = await panel.boundingBox();
			log[`${tag}-sheetHeight`] = b ? Math.round(b.height) : null;
		}
		await shot(page, `${tag}-3-options-open`);
		if (theme === "light") {
			await panel.getByRole("radio", { name: "Your followers" }).click();
			await panel.getByRole("switch").click();
			await page.waitForTimeout(300);
			await shot(page, `${tag}-4-options-set`);
			await page.keyboard.press("Escape");
			await page.waitForTimeout(300);
			await box.click();
			await page.keyboard.type(`Night run at 21:00, Expert tour. Who's in? (${view})`, { delay: 10 });
			const resp = page.waitForResponse((r) => r.request().method() === "POST" && /posts/.test(r.url()), { timeout: 15000 });
			await page.getByRole("button", { name: "Post", exact: true }).click();
			const agree = page.getByRole("button", { name: "Agree and post" });
			if (await agree.waitFor({ timeout: 3000 }).then(() => true, () => false)) await agree.click();
			log[`${tag}-postStatus`] = (await resp).status();
			await page.waitForTimeout(1500);
			const text = page.locator('p, div').filter({ hasText: `(${view})` }).filter({ hasNot: page.locator('[contenteditable]') }).last();
			await text.waitFor({ timeout: 15000 });
			const post = text.locator('xpath=ancestor::*[.//button[@aria-label="Post actions"]][1]');
			await post.evaluate((el) => el.scrollIntoView({ block: "center" }));
			await post.getByRole("button", { name: "Post actions" }).click();
			await page.getByRole("menuitem", { name: "Post options" }).click();
			await page.waitForTimeout(600);
			const dlg = page.getByRole("dialog");
			log[`${tag}-editDialog`] = await dlg.isVisible();
			log[`${tag}-editFollowersChecked`] = await dlg.getByRole("radio", { name: "Your followers" }).getAttribute("aria-checked");
			await shot(page, `${tag}-5-edit-existing`);
		}
		await ctx.close();
	}
}
// A non-follower sees the limit note on the desktop post.
const ctx2 = await ctxFor("desktop", "light", user2State);
const p2 = await ctx2.newPage();
await p2.goto(`${base}/guilds/OWL`, { waitUntil: "networkidle" });
await settle(p2);
const ptext = p2.getByText("(desktop)", { exact: false }).first();
log.otherSeesPost = await ptext.isVisible();
await ptext.evaluate((el) => el.scrollIntoView({ block: "start" }));
await p2.waitForTimeout(400);
await shot(p2, "other-user-feed");
await ctx2.close();
console.log(JSON.stringify(log, null, 1));
await browser.close();
