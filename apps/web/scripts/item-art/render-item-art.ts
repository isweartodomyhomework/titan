// Renders the code-built shop item pictures (titan#1048 Map Ballot, #1049
// Horsemann Egg, #1050 Golden Key, #1051 Party Popper, #1062 Deflator, #1063
// Dud Nuke, #1064 Weather Machine, #1065 Party Pack, #1066 Contract Booster,
// #935 Medal Shower, Pinata, Chat Megaphone, Hot Potato, #1074 MvM Cash
// Pack and MvM Tour Ticket, and #1075 Legend Eggs legend-egg-1 to 7) into
// public/art/items/<name>.webp:
//
//   bun apps/web/scripts/item-art/render-item-art.ts [--out dir] [name ...]
//
// With no names, all of them are drawn. Each item is a small scene file
// (<name>-scene.js, e.g. map-ballot-scene.js, party-pack-scene.js) on the
// shared stage in item-art-stage.js, which is lit and framed like the Encore
// Ticket (render-encore-ticket.ts). Lettering
// uses the site's display font (public/fonts/og/MonaSans-ExtraBold-Wide.ttf).
// With --out, a PNG copy is written too, for review.
//
// Medal Shower and MvM Cash Pack are real game art (titan#1130): the cash
// pickup model titan.tf serves and TF2 Wiki renders of the badge model. The
// page fetches them through /remote/<host>/<path> here (only the hosts in
// REMOTE), so those two need the network. On GitHub Actions:
//   gh workflow run item-art.yml -f items="medal-shower mvm-cash-pack"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { build, serve } from "bun";

const args = process.argv.slice(2);
const at = args.indexOf("--out");
const review = at >= 0;
const out = review
	? (args[at + 1] ?? "")
	: join(import.meta.dir, "../../public/art/items");
const names = args.filter((a, i) => a !== "--out" && (!review || i !== at + 1));

const built = await build({
	entrypoints: [join(import.meta.dir, "render-item-art-page.ts")],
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
/** Hosts the page may fetch real game art from, over HTTPS. */
const REMOTE = new Set(["titan.tf", "wiki.teamfortress.com"]);

async function remote(path: string): Promise<Response> {
	const [host = "", ...rest] = path.slice("/remote/".length).split("/");
	if (!REMOTE.has(host)) {
		return new Response(`not an art host: ${host}`, { status: 403 });
	}
	const url = `https://${host}/${rest.join("/")}`;
	const res = await fetch(url, {
		headers: { "user-agent": "titan-item-art/1.0" },
	});
	if (!res.ok) {
		console.error(`${url}: HTTP ${res.status}`);
		return new Response(`${url}: HTTP ${res.status}`, { status: 502 });
	}
	console.log(`fetched ${url}`);
	return new Response(await res.arrayBuffer(), {
		headers: {
			"content-type":
				res.headers.get("content-type") ?? "application/octet-stream",
		},
	});
}

const server = serve({
	fetch: (req) => {
		const path = new URL(req.url).pathname;
		if (path.startsWith("/remote/")) {
			return remote(path);
		}
		if (path === "/items.js") {
			return new Response(code, {
				headers: { "content-type": "text/javascript" },
			});
		}
		if (path === "/display.ttf") {
			return new Response(font, { headers: { "content-type": "font/ttf" } });
		}
		return new Response(
			'<!doctype html><meta charset="utf-8"><script type="module" src="/items.js"></script>',
			{ headers: { "content-type": "text/html" } }
		);
	},
	hostname: "127.0.0.1",
	port: 0,
});

const browser = await chromium.launch({
	args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
let failed = false;
try {
	const page = await browser.newPage();
	page.on("pageerror", (e) => {
		failed = true;
		console.error(e);
	});
	const query = names.length ? `?items=${names.join(",")}` : "";
	await page.goto(`http://127.0.0.1:${server.port}/${query}`);
	await page.waitForFunction("window.itemPictures || window.itemError", null, {
		timeout: 300_000,
	});
	const error = await page.evaluate("window.itemError");
	if (error) {
		throw new Error(String(error));
	}
	const pictures = (await page.evaluate("window.itemPictures")) as Record<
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
if (failed) {
	process.exit(1);
}
