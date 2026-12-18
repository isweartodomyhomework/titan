import { chromium } from "@playwright/test";
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, storageState: "/tmp/eng3-788-shots/user.json" });
const p = await c.newPage();
await p.goto("http://localhost:3189/guilds/OWL", { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
console.log(await p.evaluate(() => {
	const all = [...document.querySelectorAll("body *")].filter((e) => e.childElementCount === 0 && e.textContent.includes("(desktop)"));
	return all.map((e) => { let a = e; const out = []; for (let i = 0; i < 10 && a; i++) { out.push(a.tagName + "." + (a.className || "").toString().slice(0, 40) + " btns=" + [...a.querySelectorAll("button")].map((x) => x.getAttribute("aria-label") || x.textContent.trim().slice(0, 15)).join("|").slice(0, 200)); a = a.parentElement; } return out.join("\n"); }).join("\n----\n");
}));
await b.close();
