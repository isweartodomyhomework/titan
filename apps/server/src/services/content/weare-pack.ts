// The "We Are Titan" content pack: every picture on the /weare wall, which
// Titan Desktop saves to the player's Pictures folder (target `pictures`,
// never TF2). Pure helpers for scripts/build-weare-pack.ts: no database, no
// network.
import type { GallerySetId } from "@hype/contracts/gallery";
import { z } from "zod";

import {
	GALLERY_MEDIA_BASE,
	galleryExtOf,
	galleryObjectKeys,
	isGalleryKey,
} from "../gallery/images-keys";
import {
	type ContentFileInput,
	isSafeContentPath,
	type PublishPackInput,
} from "./manifest";

export const WEARE_SET: GallerySetId = "weare";
export const WEARE_PACK = {
	description:
		"Every picture on the We Are Titan wall, saved to your Pictures folder. Nothing goes into TF2.",
	key: "weare-titan",
	name: "We Are Titan",
	target: "pictures",
} as const;

/** One picture of the wall (a GalleryImage row or an archive manifest row). */
export interface WearePicture {
	ext: string;
	key: string;
	/** Original file name. */
	name: string;
	/** Original size in bytes, when known. */
	size?: number | null;
	takenAt?: Date | null;
}

/** sha256 and size of a picture's original, by gallery key. */
export interface PictureHash {
	sha256: string;
	size: number;
}
export type HashCache = Record<string, PictureHash>;

const SHA256_RE = /^[a-f0-9]{64}$/;
const MEDIA_ORIGIN = new URL(GALLERY_MEDIA_BASE).origin;
const TEMPLATE_RE = /\{(key|ext|name)\}/g;

/** Public URL of a picture's original on R2 (`gallery/weare/orig/<key>.<ext>`). */
export const weareOriginalUrl = (picture: Pick<WearePicture, "ext" | "key">) =>
	`${MEDIA_ORIGIN}/${galleryObjectKeys(WEARE_SET, picture.key, picture.ext).original}`;

/**
 * URL from a `{key}` / `{ext}` / `{name}` template (a mirror the bytes are
 * read from), each value URL-encoded.
 */
export const fillUrlTemplate = (template: string, picture: WearePicture) =>
	template.replace(TEMPLATE_RE, (_, field: "ext" | "key" | "name") =>
		encodeURIComponent(
			field === "ext"
				? (galleryExtOf(picture.ext) ?? picture.ext)
				: picture[field]
		)
	);

const isValidDate = (date: Date | null | undefined): date is Date =>
	date instanceof Date && !Number.isNaN(date.getTime());

/**
 * Where a picture goes inside the pack: `<year>/<YYYY-MM-DD> <key>.<ext>` by
 * its UTC date, `Undated/<key>.<ext>` without one. The key keeps every name
 * unique, also on case-folding file systems.
 */
export function wearePackPath(picture: WearePicture): string {
	const ext = galleryExtOf(picture.ext);
	if (!(ext && isGalleryKey(picture.key))) {
		throw new Error(`Bad picture ${picture.key}.${picture.ext}`);
	}
	const file = `${picture.key}.${ext}`;
	if (!isValidDate(picture.takenAt)) {
		return `Undated/${file}`;
	}
	const day = picture.takenAt.toISOString().slice(0, 10);
	return `${day.slice(0, 4)}/${day} ${file}`;
}

/** Oldest first, undated last, then by key: a stable order for `--limit`. */
export function sortPictures<T extends WearePicture>(
	pictures: readonly T[]
): T[] {
	const time = (p: WearePicture) =>
		isValidDate(p.takenAt) ? p.takenAt.getTime() : Number.POSITIVE_INFINITY;
	return [...pictures].sort(
		(a, b) => time(a) - time(b) || (a.key < b.key ? -1 : Number(a.key > b.key))
	);
}

/** Drops repeated keys (the first row wins). */
export function uniquePictures<T extends WearePicture>(
	pictures: readonly T[]
): T[] {
	const seen = new Set<string>();
	return pictures.filter((p) => {
		if (seen.has(p.key)) {
			return false;
		}
		seen.add(p.key);
		return true;
	});
}

/** Manifest files for the pictures that have a hash; throws on a bad path. */
export function wearePackFiles(
	pictures: readonly WearePicture[],
	hashes: Readonly<HashCache>
): ContentFileInput[] {
	const paths = new Set<string>();
	const files: ContentFileInput[] = [];
	for (const picture of pictures) {
		const hash = hashes[picture.key];
		if (!hash) {
			continue;
		}
		const path = wearePackPath(picture);
		const folded = path.toLowerCase();
		if (!isSafeContentPath(path) || paths.has(folded)) {
			throw new Error(`Unusable pack path "${path}"`);
		}
		paths.add(folded);
		files.push({
			path,
			sha256: hash.sha256,
			size: hash.size,
			url: weareOriginalUrl(picture),
		});
	}
	return files;
}

export const wearePackInput = (
	files: ContentFileInput[]
): PublishPackInput => ({ ...WEARE_PACK, files });

const pictureHash = z.object({
	sha256: z.string().regex(SHA256_RE),
	size: z.number().int().nonnegative(),
});

/**
 * Reads a hash cache file's text. Entries are keyed by gallery key, which is
 * the MD5 prefix of the bytes, so an entry never goes stale; bad entries
 * are dropped (they are hashed again).
 */
export function parseHashCache(text: string): HashCache {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return {};
	}
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return {};
	}
	const cache: HashCache = {};
	for (const [key, value] of Object.entries(raw)) {
		const parsed = pictureHash.safeParse(value);
		if (isGalleryKey(key) && parsed.success) {
			cache[key] = parsed.data;
		}
	}
	return cache;
}

const archiveRow = z.object({
	ext: z.string().refine((ext) => galleryExtOf(ext) !== null, "Bad file type"),
	key: z.string().refine(isGalleryKey, "Bad key"),
	md5: z.string().optional(),
	name: z.string().min(1),
	size: z.number().int().nonnegative().nullish(),
	takenAt: z.coerce.date().nullish(),
});

/**
 * Rows of a wall's archive manifest (`gallery/weare/manifest.json`, as read by
 * gallery:import): `{ set, images: [{ key, ext, name, size, takenAt, md5 }] }`.
 */
export function parseArchiveManifest(raw: unknown): WearePicture[] {
	const manifest = z
		.object({ images: z.array(archiveRow), set: z.string().optional() })
		.parse(raw);
	if (manifest.set && manifest.set !== WEARE_SET) {
		throw new Error(`Manifest is for set "${manifest.set}", not ${WEARE_SET}`);
	}
	return manifest.images.map(({ ext, key, name, size, takenAt }) => ({
		ext,
		key,
		name,
		size: size ?? null,
		takenAt: takenAt ?? null,
	}));
}
