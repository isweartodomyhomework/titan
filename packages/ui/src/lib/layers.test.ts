/// <reference types="bun" />
// A popover, hover card or tooltip opened from inside a dialog must not be
// drawn behind the dialog's backdrop (#1041). Every floating box takes its
// layer from FLOATING_LAYER, and that layer is above every backdrop.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { FLOATING_LAYER } from "./layers";

const ROOT = join(import.meta.dir, "../../../..");
const DIRS = [
	"packages/ui/src",
	"packages/site/src",
	"apps/web/src",
	"apps/desktop/src",
];
const SOURCE = /\.tsx$/;
const TEST_FILE = /\.test\.tsx$/;
/** A positioner that writes its own layer instead of FLOATING_LAYER. */
const OWN_LAYER = /\.Positioner\b[^>]*?\bclassName="[^"]*\bz-/;
/** The layer of a dialog's, sheet's or drawer's dimmed backdrop. */
const BACKDROP_LAYER = /motion-backdrop[^"]*?\bz-(\d+)/g;
const LAYER = /\bz-(\d+)\b/;
const BACKDROPS = [
	"packages/ui/src/components/alert-dialog.tsx",
	"packages/ui/src/components/bottom-sheet.tsx",
	"packages/ui/src/components/dialog.tsx",
	"packages/ui/src/components/sheet.tsx",
];

const walk = (dir: string, out: string[] = []): string[] => {
	let names: string[] = [];
	try {
		names = readdirSync(dir);
	} catch {
		return out;
	}
	for (const name of names) {
		if (name === "node_modules" || name.startsWith(".")) {
			continue;
		}
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			walk(path, out);
		} else if (SOURCE.test(name) && !TEST_FILE.test(name)) {
			out.push(path);
		}
	}
	return out;
};

const layerOf = (classes: string) => Number(LAYER.exec(classes)?.[1]);

describe("floating layers", () => {
	test("the pattern sees a positioner with its own layer", () => {
		expect(
			'<PopoverPrimitive.Positioner\n\talign="start"\n\tclassName="isolate z-50"\n>'
		).toMatch(OWN_LAYER);
		expect(
			"<PopoverPrimitive.Positioner\n\tclassName={FLOATING_LAYER}\n>"
		).not.toMatch(OWN_LAYER);
	});

	test("every positioner uses FLOATING_LAYER", () => {
		const hits: string[] = [];
		for (const dir of DIRS) {
			for (const file of walk(join(ROOT, dir))) {
				if (OWN_LAYER.test(readFileSync(file, "utf8"))) {
					hits.push(file.slice(ROOT.length + 1).replaceAll("\\", "/"));
				}
			}
		}
		expect(hits).toEqual([]);
	});

	test("sits above every dialog, sheet and drawer backdrop", () => {
		const floating = layerOf(FLOATING_LAYER);
		expect(floating).toBeGreaterThan(0);
		for (const file of BACKDROPS) {
			const text = readFileSync(join(ROOT, file), "utf8");
			const layers = [...text.matchAll(BACKDROP_LAYER)].map((m) =>
				Number(m[1])
			);
			expect(layers.length).toBeGreaterThan(0);
			for (const layer of layers) {
				expect(floating).toBeGreaterThan(layer);
			}
		}
	});
});
