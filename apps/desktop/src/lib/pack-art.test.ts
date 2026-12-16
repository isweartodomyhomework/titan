import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { BRAND_KIT } from "./extras";
import { MODS } from "./mods";
import { PACK_SHOTS, packArt, pictureCount } from "./pack-art";

const PUBLIC = join(import.meta.dir, "../../public");
const onDisk = (url: string) => existsSync(join(PUBLIC, url));

describe("pack art", () => {
	test("every listed picture is bundled", () => {
		for (const key of Object.keys(PACK_SHOTS)) {
			const art = packArt(key);
			expect(art).not.toBeNull();
			for (const url of [
				art?.cover ?? "",
				art?.logo ?? "",
				...(art?.shots ?? []),
			]) {
				expect(onDisk(url)).toBe(true);
			}
		}
		for (const { art } of [...Object.values(MODS), BRAND_KIT]) {
			for (const url of [art.cover, art.logo, ...art.shots]) {
				expect(onDisk(url)).toBe(true);
			}
		}
	});

	test("every bundled pack folder is listed, with all its shots", () => {
		// Loose files beside the folders are the pack icons (PackIcon).
		const folders = readdirSync(join(PUBLIC, "packs"), {
			withFileTypes: true,
		}).filter((entry) => entry.isDirectory());
		expect(folders.length).toBe(Object.keys(PACK_SHOTS).length);
		for (const { name: key } of folders) {
			const dir = join(PUBLIC, "packs", key, "shots");
			const shots = existsSync(dir) ? readdirSync(dir).length : 0;
			expect(PACK_SHOTS[key]).toBe(shots);
		}
	});

	test("a pack with no art gets null, so its icon stays", () => {
		expect(packArt("mode-new")).toBeNull();
	});

	test("the picture count is the cover and the shots", () => {
		expect(pictureCount(packArt("core"))).toBe(5);
		expect(pictureCount(packArt("mode-ff2"))).toBe(0);
		expect(pictureCount(null)).toBe(0);
	});

	test("mods link to the web only", () => {
		for (const mod of Object.values(MODS)) {
			for (const [, url] of mod.links) {
				expect(url.startsWith("https://")).toBe(true);
			}
		}
	});
});
