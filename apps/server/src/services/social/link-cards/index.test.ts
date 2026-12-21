// Building and keeping link cards (#237) with a stand-in fetch: which layout a
// card gets from its picture, what is dropped, and how long answers are kept.
import { describe, expect, test } from "bun:test";

import type { FetchRequest, FetchResult } from "../news/fetch";
import {
	buildLinkCard,
	CARD_TTL_MS,
	createLinkCards,
	type LinkCardDeps,
	MISS_TTL_MS,
} from "./index";

const PAGE = "https://news.example.com/story";
const PICTURE = "https://cdn.example.com/card.png";

const png = (width: number, height: number) => {
	const b = Buffer.alloc(24);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
	b.writeUInt32BE(13, 8);
	b.write("IHDR", 12, "latin1");
	b.writeUInt32BE(width, 16);
	b.writeUInt32BE(height, 20);
	return b;
};

const answer = (
	url: string,
	contentType: string,
	body: Buffer
): FetchResult => ({
	body,
	contentType,
	etag: null,
	lastModified: null,
	notModified: false,
	url,
});

const html = (head: string) =>
	Buffer.from(`<html><head>${head}</head><body></body></html>`);

/** A fetch that answers from a table and records what was asked. */
function fakeDeps(table: Record<string, FetchResult | Error>) {
	const asked: FetchRequest[] = [];
	let clock = 1_000_000;
	const deps: LinkCardDeps = {
		fetch: (req) => {
			asked.push(req);
			const found = table[req.url];
			if (!found) {
				return Promise.reject(new Error(`unexpected fetch of ${req.url}`));
			}
			return found instanceof Error
				? Promise.reject(found)
				: Promise.resolve(found);
		},
		now: () => clock,
	};
	return {
		asked,
		deps,
		tick: (ms: number) => {
			clock += ms;
		},
	};
}

const STORY_HEAD = `<title>Story | News</title>
	<meta property="og:title" content="The story">
	<meta property="og:description" content="What happened">
	<meta property="og:site_name" content="News">
	<meta property="og:image" content="${PICTURE}">`;

describe("buildLinkCard", () => {
	test("a wide picture makes a large card", async () => {
		const { asked, deps } = fakeDeps({
			[PAGE]: answer(PAGE, "text/html; charset=utf-8", html(STORY_HEAD)),
			[PICTURE]: answer(PICTURE, "image/png", png(1200, 630)),
		});
		expect(await buildLinkCard(PAGE, deps)).toEqual({
			description: "What happened",
			domain: "news.example.com",
			image: { height: 630, url: PICTURE, width: 1200 },
			layout: "large",
			siteName: "News",
			title: "The story",
			url: PAGE,
		});
		// Head only, cut rather than refused, for both reads.
		expect(asked.map((r) => [r.url, r.truncate, r.until])).toEqual([
			[PAGE, true, "</head>"],
			[PICTURE, true, undefined],
		]);
	});

	test("the picture's real size wins over the page's claim", async () => {
		const { deps } = fakeDeps({
			[PAGE]: answer(
				PAGE,
				"text/html",
				html(
					`${STORY_HEAD}<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`
				)
			),
			[PICTURE]: answer(PICTURE, "image/png", png(200, 200)),
		});
		const card = await buildLinkCard(PAGE, deps);
		expect(card?.image).toEqual({ height: 200, url: PICTURE, width: 200 });
		expect(card?.layout).toBe("compact");
	});

	test("a picture that is not one, or fails, leaves a text card", async () => {
		for (const picture of [
			answer(PICTURE, "image/png", Buffer.from("<html>not a picture</html>")),
			new Error("TIMEOUT"),
		]) {
			const { deps } = fakeDeps({
				[PAGE]: answer(PAGE, "text/html", html(STORY_HEAD)),
				[PICTURE]: picture,
			});
			// biome-ignore lint/performance/noAwaitInLoops: one case at a time, each with its own fakes
			const card = await buildLinkCard(PAGE, deps);
			expect(card?.image).toBeNull();
			expect(card?.layout).toBe("text");
			expect(card?.title).toBe("The story");
		}
	});

	test("no card for a page that is not HTML or says nothing", async () => {
		const pdf = fakeDeps({
			[PAGE]: answer(PAGE, "application/pdf", Buffer.from("%PDF-1.7")),
		});
		expect(await buildLinkCard(PAGE, pdf.deps)).toBeNull();
		const empty = fakeDeps({
			[PAGE]: answer(PAGE, "text/html", html("<meta charset=utf-8>")),
		});
		expect(await buildLinkCard(PAGE, empty.deps)).toBeNull();
	});

	test("a page with only a description is titled by its site or domain", async () => {
		const { deps } = fakeDeps({
			[PAGE]: answer(
				PAGE,
				"text/html",
				html('<meta name="description" content="Only this">')
			),
		});
		const card = await buildLinkCard(PAGE, deps);
		expect(card?.title).toBe("news.example.com");
		expect(card?.layout).toBe("text");
	});
});

describe("createLinkCards", () => {
	test("refused addresses are never fetched", async () => {
		const { asked, deps } = fakeDeps({});
		const cards = createLinkCards(deps);
		for (const raw of [
			"http://127.0.0.1/",
			"http://169.254.169.254/latest/meta-data/",
			"http://localhost/",
			"https://example.com:8443/",
			"ftp://example.com/",
			"not a link",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: each refusal is checked on its own
			expect(await cards.cardFor(raw)).toBeNull();
		}
		expect(asked).toEqual([]);
		expect(cards.size()).toBe(0);
	});

	test("a card is kept a day, one fetch per address at a time", async () => {
		const { asked, deps, tick } = fakeDeps({
			[PAGE]: answer(PAGE, "text/html", html("<title>Kept</title>")),
		});
		const cards = createLinkCards(deps);
		const [a, b] = await Promise.all([
			cards.cardFor(PAGE),
			cards.cardFor(`${PAGE}#part`),
		]);
		expect(a?.title).toBe("Kept");
		expect(b).toBe(a);
		expect(asked).toHaveLength(1);

		tick(CARD_TTL_MS - 1);
		await cards.cardFor(PAGE);
		expect(asked).toHaveLength(1);
		tick(2);
		await cards.cardFor(PAGE);
		expect(asked).toHaveLength(2);
	});

	test("a page with nothing to show is asked again after an hour", async () => {
		const { asked, deps, tick } = fakeDeps({
			[PAGE]: new Error("UNREACHABLE"),
		});
		const cards = createLinkCards(deps);
		expect(await cards.cardFor(PAGE)).toBeNull();
		tick(MISS_TTL_MS - 1);
		expect(await cards.cardFor(PAGE)).toBeNull();
		expect(asked).toHaveLength(1);
		tick(2);
		await cards.cardFor(PAGE);
		expect(asked).toHaveLength(2);
	});
});
