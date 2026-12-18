// Renders the Juggernaut Disc item picture (titan#946) from its 3D scene
// (juggernaut-disc-scene.js) into public/art/items/juggernaut-disc.webp:
//
//   bun apps/web/scripts/item-art/render-juggernaut-disc.ts [--out dir]
//
// Built in code like the currency coins (scripts/coin/render-coin.ts), so
// the picture can be redrawn after a change to the look. With --out, a PNG
// copy is written too, for review.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { build, serve } from "bun";

const at = process.argv.indexOf("--out");
const review = at > 0;
const out = review
	? (process.argv[at + 1] ?? "")
	: join(import.meta.dir, "../../public/art/items");

const built = await build({
	entrypoints: [join(import.meta.dir, "render-juggernaut-disc-page.ts")],
	minify: true,
	target: "browser",
});
if (!built.success) {
	console.error(built.logs.join("\n"));
	process.exit(1);
}
const code = await built.outputs[0]?.text();
const server = serve({
	fetch: (req) =>
		new URL(req.url).pathname === "/disc.js"
			? new Response(code, { headers: { "content-type": "text/javascript" } })
			: new Response(
					'<!doctype html><meta charset="utf-8"><script type="module" src="/disc.js"></script>',
					{ headers: { "content-type": "text/html" } }
				),
	hostname: "127.0.0.1",
	port: 0,
});

const browser = await chromium.launch({
	args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
	const page = await browser.newPage();
	page.on("pageerror", (e) => console.error(e));
	await page.goto(`http://127.0.0.1:${server.port}/`);
	await page.waitForFunction("window.discPictures", null, { timeout: 300_000 });
	const pictures = (await page.evaluate("window.discPictures")) as Record<
		string,
		string
	>;
	mkdirSync(out, { recursive: true });
	for (const [name, url] of Object.entries(pictures)) {
		if (!review && name.endsWith(".png")) {
			continue;
		}
		const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
		writeFileSync(join(out, name), bytes);
		console.log(`${name}  ${(bytes.length / 1024).toFixed(1)} KB`);
	}
} finally {
	await browser.close();
	server.stop();
}
