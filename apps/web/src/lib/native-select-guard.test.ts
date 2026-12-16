import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * The browser's own `<select>` opens as a plain grey list that looks nothing
 * like the site. Every picker is `OptionSelect` (or the styled `Select` for
 * options with pictures), from packages/ui.
 */
const ROOT = join(import.meta.dir, "../../../..");
const NATIVE = /<select[\s>]|createElement\(\s*["']select["']|NativeSelect\b/;
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;

describe("native selects", () => {
	test("nothing on the site opens the browser's own menu", () => {
		const files = [
			"apps/web/src",
			"packages/site/src",
			"packages/ui/src",
		].flatMap((dir) =>
			readdirSync(join(ROOT, dir), { recursive: true })
				.map((file) => join(dir, String(file)))
				.filter((file) => file.endsWith(".tsx"))
		);
		const found = files.filter((file) =>
			NATIVE.test(readFileSync(join(ROOT, file), "utf8").replace(COMMENT, ""))
		);
		expect(files.length).toBeGreaterThan(500);
		expect(found).toEqual([]);
	});

	test("the check sees a native select", () => {
		expect(NATIVE.test('<select id="sort">')).toBe(true);
		expect(NATIVE.test("<Select value={sort}>")).toBe(false);
	});
});
