// Which link of a post gets the card (#237), on HTML as the post formatter
// draws it (apps/server services/core/format.ts).
import { describe, expect, test } from "bun:test";

import { cardableUrl, cardDomain, cardLinkOf, mayHoldLink } from "./link-cards";

const OUT = 'rel="nofollow noopener noreferrer ugc" target="_blank"';

describe("cardLinkOf", () => {
	test("the first outside link", () => {
		expect(
			cardLinkOf(
				`<p>read <a href="https://example.com/a" ${OUT}>this</a> and <a href="https://other.org/" ${OUT}>that</a></p>`
			)
		).toBe("https://example.com/a");
	});

	test("an entity in the address is decoded", () => {
		expect(
			cardLinkOf(`<p><a href="https://example.com/?a=1&amp;b=2">x</a></p>`)
		).toBe("https://example.com/?a=1&b=2");
	});

	test("titan.tf pages get a card too", () => {
		expect(cardLinkOf('<p><a href="https://titan.tf/maps">maps</a></p>')).toBe(
			"https://titan.tf/maps"
		);
	});

	test("mentions and site paths are skipped", () => {
		expect(
			cardLinkOf(
				'<p><a class="mention" href="/u/76561198000000000">@Pyro</a> <a href="/maps">maps</a> <a href="https://example.com/">x</a></p>'
			)
		).toBe("https://example.com/");
	});

	test("links to pictures, video and sound files are skipped", () => {
		expect(
			cardLinkOf(
				'<p><a href="https://i.example.com/cat.PNG">cat</a> <a href="https://cdn.example.com/clip.mp4">clip</a> <a href="https://example.com/post">post</a></p>'
			)
		).toBe("https://example.com/post");
	});

	test("a link inside a spoiler is never previewed", () => {
		expect(
			cardLinkOf(
				'<p><span class="spoiler"><span class="text-red-500"><a href="https://secret.example/">x</a></span></span></p>'
			)
		).toBeNull();
		expect(
			cardLinkOf(
				'<div class="spoiler" role="button"><p><a href="https://secret.example/">x</a></p></div><p><a href="https://example.com/">ok</a></p>'
			)
		).toBe("https://example.com/");
	});

	test("a post with an embedded video keeps the video's own card", () => {
		expect(
			cardLinkOf(
				'<p><a href="https://example.com/">x</a></p><div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/abc" allowfullscreen="true" loading="lazy"></iframe></div>'
			)
		).toBeNull();
	});

	test("other schemes and plain text give nothing", () => {
		expect(cardLinkOf('<p><a href="mailto:a@example.com">mail</a></p>')).toBe(
			null
		);
		expect(cardLinkOf("<p>https://example.com without a link</p>")).toBeNull();
		expect(cardLinkOf("")).toBeNull();
	});
});

describe("cardableUrl", () => {
	test.each([
		"ftp://example.com/",
		"https://user:pw@example.com/",
		"https://example.com/a.webm",
		`https://example.com/${"a".repeat(2100)}`,
		"https://",
	])("%s gets no card", (href) => {
		expect(cardableUrl(href)).toBeNull();
	});

	test("a web page does", () => {
		expect(cardableUrl("http://Example.com/page?x=1")).toBe(
			"http://example.com/page?x=1"
		);
	});
});

describe("cardDomain and mayHoldLink", () => {
	test("the shown host has no www", () => {
		expect(cardDomain("https://www.example.com/a")).toBe("example.com");
		expect(cardDomain("not a url")).toBe("");
	});

	test("only a draft with an address is looked at", () => {
		expect(mayHoldLink("see https://example.com")).toBe(true);
		expect(mayHoldLink("see www.example.com")).toBe(true);
		expect(mayHoldLink("no link here, www. alone")).toBe(false);
	});
});
