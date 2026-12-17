import { describe, expect, test } from "bun:test";
import { join } from "node:path";

import { readStylesheet } from "@/lib/read-stylesheet";
import { BACKDROPS, backdropById, backdropSlug } from "./backdrops";

const css = readStylesheet(join(import.meta.dir, "..", "..", "backdrops.css"));

const ID = /^backdrop-[a-z-]+$/;
const ART_RULE = /\.flair-backdrop--([a-z-]+)/g;

// That every item has its art and its motion: components/flair/backdrops.test.ts.
describe("avatar backdrops", () => {
	test("ids are unique and in Flair's shape", () => {
		const ids = BACKDROPS.map((backdrop) => backdrop.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) {
			expect(id).toMatch(ID);
		}
	});

	test("the art has no rule without an item", () => {
		const slugs = new Set(BACKDROPS.map((b) => backdropSlug(b.id)));
		for (const [, slug] of css.matchAll(ART_RULE)) {
			expect(slugs.has(slug as string)).toBe(true);
		}
	});

	test("an unknown or missing id is no backdrop: the team wall shows", () => {
		expect(backdropById("backdrop-sunburst")?.name).toBe("Sunburst");
		expect(backdropById("backdrop-nope")).toBeNull();
		expect(backdropById(null)).toBeNull();
		expect(backdropById(undefined)).toBeNull();
	});
});
