// What a link card says about a page (#237): Open Graph and Twitter tags
// first, then <title> and the meta description; text decoded and cut,
// pictures https only and resolved against the page.
import { describe, expect, test } from "bun:test";

import {
	cardLayout,
	cleanMetaText,
	decodePage,
	headCharset,
	parseLinkMeta,
} from "./parse";

const PAGE = "https://news.example.com/2026/12/story";

const page = (head: string, body = "") =>
	`<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

describe("parseLinkMeta", () => {
	test("Open Graph tags win", () => {
		const meta = parseLinkMeta(
			page(`
				<title>Page title | Example</title>
				<meta name="description" content="Plain description">
				<meta property="og:title" content="The &quot;real&quot; title &amp; more">
				<meta property="og:description" content="What it is about">
				<meta property="og:site_name" content="Example News">
				<meta property="og:image" content="https://cdn.example.com/a.jpg">
				<meta property="og:image:width" content="1200">
				<meta property="og:image:height" content="630">
			`),
			PAGE
		);
		expect(meta).toEqual({
			description: "What it is about",
			image: "https://cdn.example.com/a.jpg",
			imageHeight: 630,
			imageWidth: 1200,
			largeImage: false,
			siteName: "Example News",
			title: 'The "real" title & more',
		});
	});

	test("attributes in any order and quoting, keys in any case", () => {
		const meta = parseLinkMeta(
			page(`<META content='Single quoted' PROPERTY='OG:TITLE'>
				<meta content=Unquoted name=twitter:description>`),
			PAGE
		);
		expect(meta.title).toBe("Single quoted");
		expect(meta.description).toBe("Unquoted");
	});

	test("Twitter tags, then <title> and the meta description, as fallbacks", () => {
		const twitter = parseLinkMeta(
			page(`<meta name="twitter:card" content="summary_large_image">
				<meta name="twitter:title" content="Tweet title">
				<meta name="twitter:image" content="/img/card.png">`),
			PAGE
		);
		expect(twitter.title).toBe("Tweet title");
		expect(twitter.largeImage).toBe(true);
		// A relative picture is resolved against the page.
		expect(twitter.image).toBe("https://news.example.com/img/card.png");

		const plain = parseLinkMeta(
			page(`<title>
				Just a   title
			</title><meta name="description" content="Says &#8220;hi&#8221;">`),
			PAGE
		);
		expect(plain.title).toBe("Just a title");
		expect(plain.description).toBe("Says \u201chi\u201d");
		expect(plain.image).toBeNull();
		expect(plain.siteName).toBeNull();
	});

	test("og:image:secure_url is preferred; plain http pictures are dropped", () => {
		expect(
			parseLinkMeta(
				page(`<meta property="og:image" content="http://cdn.example.com/a.jpg">
					<meta property="og:image:secure_url" content="https://cdn.example.com/a.jpg">`),
				PAGE
			).image
		).toBe("https://cdn.example.com/a.jpg");
		expect(
			parseLinkMeta(
				page(
					'<meta property="og:title" content="x"><meta property="og:image" content="http://cdn.example.com/a.jpg">'
				),
				"http://insecure.example.com/"
			).image
		).toBeNull();
		expect(
			parseLinkMeta(
				page(
					'<meta property="og:image" content="data:image/png;base64,AAAA"><meta property="og:image" content="javascript:alert(1)">'
				),
				PAGE
			).image
		).toBeNull();
	});

	test("tags in comments, scripts and the body do not count", () => {
		const meta = parseLinkMeta(
			`<html><head><!-- <meta property="og:title" content="commented"> -->
			<script>document.write('<meta property="og:title" content="scripted">')</script>
			<title>Head title</title></head>
			<body><meta property="og:title" content="in the body"></body></html>`,
			PAGE
		);
		expect(meta.title).toBe("Head title");
	});

	test("markup in a tag's text is dropped and long text is cut", () => {
		const meta = parseLinkMeta(
			page(
				`<meta property="og:title" content="&lt;b&gt;Bold&lt;/b&gt; claim"><meta property="og:description" content="${"word ".repeat(200)}">`
			),
			PAGE
		);
		expect(meta.title).toBe("<b>Bold</b> claim");
		expect(meta.description.length).toBeLessThanOrEqual(300);
		expect(meta.description.endsWith("…")).toBe(true);
	});

	test("bad picture sizes are ignored", () => {
		const meta = parseLinkMeta(
			page(`<meta property="og:image" content="https://cdn.example.com/a.jpg">
				<meta property="og:image:width" content="wide">
				<meta property="og:image:height" content="-3">`),
			PAGE
		);
		expect(meta.imageWidth).toBeNull();
		expect(meta.imageHeight).toBeNull();
	});

	test("a page with no tags says nothing", () => {
		expect(parseLinkMeta("<html><body>hello</body></html>", PAGE)).toEqual({
			description: "",
			image: null,
			imageHeight: null,
			imageWidth: null,
			largeImage: false,
			siteName: null,
			title: "",
		});
	});
});

describe("cleanMetaText", () => {
	test("cuts at a word and keeps short text whole", () => {
		expect(cleanMetaText("  one   two  ", 20)).toBe("one two");
		expect(cleanMetaText("alpha beta gamma delta", 12)).toBe("alpha beta…");
	});
});

describe("decodePage", () => {
	test("uses the header's charset, then the head's, then UTF-8", () => {
		const latin = Buffer.from(
			'<meta charset="iso-8859-1"><title>caf\u00e9</title>',
			"latin1"
		);
		expect(headCharset(latin)).toBe("iso-8859-1");
		expect(decodePage(latin, "text/html")).toContain("caf\u00e9");
		const utf8 = Buffer.from("<title>caf\u00e9</title>", "utf8");
		expect(decodePage(utf8, "text/html; charset=utf-8")).toContain("caf\u00e9");
		expect(decodePage(utf8, "text/html; charset=no-such-set")).toContain(
			"caf\u00e9"
		);
	});
});

describe("cardLayout", () => {
	test.each([
		[{ height: 630, width: 1200 }, false, "large"],
		[{ height: 300, width: 400 }, false, "large"],
		[{ height: 200, width: 399 }, true, "compact"],
		[{ height: 800, width: 800 }, false, "compact"],
		[{ height: 1200, width: 600 }, true, "compact"],
		[{ height: null, width: null }, true, "large"],
		[{ height: null, width: null }, false, "compact"],
		[null, true, "text"],
	] as const)("%o (large asked: %s) is %s", (image, large, layout) => {
		expect(cardLayout(image, large)).toBe(layout);
	});
});
