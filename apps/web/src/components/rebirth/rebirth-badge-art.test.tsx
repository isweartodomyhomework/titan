/// <reference types="bun" />

// The rebirth badge wherever a player's level shows (#774): the real art,
// small, with the number on the coin, instead of a red "R11" pill.

import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RebirthBadgeArt } from "@/components/rebirth/rebirth-badge-art";
import { RebirthMark, rebirthWords } from "@/components/rebirth/rebirth-mark";

const FONT_SIZE = /font-size="(\d+)"/;

describe("RebirthBadgeArt", () => {
	test("the full badge says R and the number", () => {
		const html = renderToStaticMarkup(<RebirthBadgeArt rebirths={12} />);
		expect(html).toContain(">R12</text>");
		expect(html).toContain('aria-label="12 rebirths"');
	});

	test("the compact one carries only the number, and the words it is given", () => {
		const words = rebirthWords(11);
		const html = renderToStaticMarkup(
			<RebirthBadgeArt compact label={words} rebirths={11} size={22} />
		);
		expect(html).toContain(">11</text>");
		expect(html).not.toContain(">R11<");
		expect(html).toContain(`<title>${words}</title>`);
		expect(html).toContain('width="22"');
	});

	test("three digits still fit the coin", () => {
		const two = renderToStaticMarkup(<RebirthBadgeArt compact rebirths={99} />);
		const three = renderToStaticMarkup(
			<RebirthBadgeArt compact rebirths={120} />
		);
		const size = (html: string) => Number(FONT_SIZE.exec(html)?.[1]);
		expect(size(three)).toBeLessThan(size(two));
	});
});

describe("RebirthMark", () => {
	test("nothing for a player without a rebirth", () => {
		for (const count of [undefined, null, 0, -1, 0.5]) {
			expect(renderToStaticMarkup(<RebirthMark count={count} />)).toBe("");
		}
	});

	test("keeps the badge's room in the line, whatever its size", () => {
		expect(renderToStaticMarkup(<RebirthMark count={3} />)).toContain(
			"size-[22px]"
		);
		expect(renderToStaticMarkup(<RebirthMark count={3} size="lg" />)).toContain(
			"size-8"
		);
	});
});
