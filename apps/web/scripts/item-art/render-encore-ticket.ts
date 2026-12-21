// Renders the Encore Ticket item picture (titan#928) from its 3D scene
// (encore-ticket-scene.js) into public/art/items/encore-ticket.webp:
//
//   bun apps/web/scripts/item-art/render-encore-ticket.ts [--out dir]
//
// Built in code like the Juggernaut Disc (render-juggernaut-disc.ts), so the
// picture can be redrawn after a change to the look. The lettering uses the
// site's display font (public/fonts/og/MonaSans-ExtraBold-Wide.ttf). With
// --out, a PNG copy is written too, for review.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { build, serve } from "bun";
import { reviewDir, writeItemPictures } from "./item-art-write";

const review = reviewDir(process.argv.slice(2));

const built = await build({
	entrypoints: [join(import.meta.dir, "render-encore-ticket-page.ts")],
	minify: true,
	target: "browser",
});
if (!built.success) {
	console.error(built.logs.join("\n"));
	process.exit(1);
}
const code = await built.outputs[0]?.text();
const font = readFileSync(
	join(import.meta.dir, "../../public/fonts/og/MonaSans-ExtraBold-Wide.ttf")
);
const server = serve({
	fetch: (req) => {
		const path = new URL(req.url).pathname;
		if (path === "/ticket.js") {
			return new Response(code, {
				headers: { "content-type": "text/javascript" },
			});
		}
		if (path === "/display.ttf") {
			return new Response(font, { headers: { "content-type": "font/ttf" } });
		}
		return new Response(
			'<!doctype html><meta charset="utf-8"><script type="module" src="/ticket.js"></script>',
			{ headers: { "content-type": "text/html" } }
		);
	},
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
	await page.waitForFunction("window.ticketPictures", null, {
		timeout: 300_000,
	});
	const pictures = (await page.evaluate("window.ticketPictures")) as Record<
		string,
		string
	>;
	writeItemPictures(pictures, review);
} finally {
	await browser.close();
	server.stop();
}
