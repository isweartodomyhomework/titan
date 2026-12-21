// Sends every URL of the sitemap to IndexNow (src/lib/indexnow.ts): reads
// the index at <base>/sitemap.xml (app/sitemap.xml/route.ts), then each
// /sitemap/<name>.xml file it lists (app/sitemap/[name]/route.ts), and POSTs
// the URLs on titan.tf to https://api.indexnow.org/indexnow, 10,000 a request.
//
//   bun run indexnow [base] [--dry-run]     (from apps/web)
//
// Run by hand after a large content change; nothing in CI calls it. The base
// defaults to https://titan.tf. Sitemap files are read one at a time, at most
// 5 a second, to stay light on the live site.
// --dry-run reads the sitemap and prints what would be sent, without
// sending. Exits 1 when a read or a submission fails.
import { INDEXNOW_ENDPOINT, indexNowBodies } from "../src/lib/indexnow";
import { readLocs } from "../src/lib/seo-sitemap";

const DEFAULT_BASE = "https://titan.tf";
const READ_GAP_MS = 200;
const TRAILING_SLASH = /\/$/;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const base = (args.find((a) => !a.startsWith("--")) ?? DEFAULT_BASE).replace(
	TRAILING_SLASH,
	""
);

async function read(url: string): Promise<string> {
	const res = await fetch(url, { headers: { accept: "application/xml" } });
	if (!res.ok) {
		throw new Error(`${url}: HTTP ${res.status}`);
	}
	return await res.text();
}

async function sitemapUrls(): Promise<string[]> {
	const files = readLocs(await read(`${base}/sitemap.xml`));
	const urls: string[] = [];
	for (const file of files) {
		// Files are on the configured site origin; read them from `base`.
		const path = new URL(file).pathname;
		// biome-ignore lint/performance/noAwaitInLoops: one file at a time, paced
		await new Promise((done) => setTimeout(done, READ_GAP_MS));
		const locs = readLocs(await read(`${base}${path}`));
		console.log(`${path}: ${locs.length} URLs`);
		urls.push(...locs);
	}
	return urls;
}

async function main() {
	const bodies = indexNowBodies(await sitemapUrls());
	const total = bodies.reduce((n, b) => n + b.urlList.length, 0);
	console.log(`${total} URLs in ${bodies.length} submissions`);
	if (dryRun) {
		return;
	}
	for (const [i, body] of bodies.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: one submission at a time
		const res = await fetch(INDEXNOW_ENDPOINT, {
			body: JSON.stringify(body),
			headers: { "content-type": "application/json; charset=utf-8" },
			method: "POST",
		});
		console.log(
			`submission ${i + 1}/${bodies.length}: HTTP ${res.status} (${body.urlList.length} URLs)`
		);
		if (!(res.ok || res.status === 202)) {
			throw new Error(`IndexNow refused: ${await res.text()}`);
		}
	}
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
