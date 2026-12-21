// Node side of the item-art scripts: writes the pictures a page handed back
// (item-art-stills.ts). By default the WebP goes to public/art/items and its
// 256px copy to public/art/items-256 (art-thumbs.test.ts keeps them paired);
// with --out <dir> everything, PNG review copies too, goes under <dir>.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { THUMB_KEY } from "./item-art-stills";

const ART = join(import.meta.dir, "../../public/art");

/** The --out folder of a script's arguments, or null to write to the site. */
export function reviewDir(args: readonly string[]): string | null {
	const at = args.indexOf("--out");
	return at >= 0 ? (args[at + 1] ?? "") : null;
}

export function writeItemPictures(
	pictures: Record<string, string>,
	review: string | null
): void {
	const items = review ?? join(ART, "items");
	const thumbs = join(review ?? ART, "items-256");
	for (const [key, url] of Object.entries(pictures)) {
		if (review === null && key.endsWith(".png")) {
			continue;
		}
		const isThumb = key.startsWith(THUMB_KEY);
		const dir = isThumb ? thumbs : items;
		const file = isThumb ? key.slice(THUMB_KEY.length) : key;
		const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, file), bytes);
		console.log(`${key}  ${(bytes.length / 1024).toFixed(1)} KB`);
	}
}
