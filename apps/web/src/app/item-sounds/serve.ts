import { bunzip2 } from "@/lib/audio/bunzip2";
import { isPackFile } from "@/lib/item-sound-packs";
import {
	fastDlSoundUrl,
	ITEM_SOUND_FOLDERS,
	isItemSoundName,
} from "@/lib/item-sounds";

/**
 * The real sound of a sound item, for its preview player (routes under
 * /item-sounds). FastDL keeps only bzip2-packed copies and lets through
 * requests from this site's pages (docs/ops/fastdl.md), so the server fetches
 * the .bz2 and unpacks it. Only the item sound folders are served, and in
 * them only "<item>.mp3" names and the files of the voice packs
 * (lib/item-sound-packs.ts); a few recent files stay in memory.
 */

const MAX_PACKED = 16 * 1024 * 1024;
const MAX_UNPACKED = 24 * 1024 * 1024;
const CACHE_ENTRIES = 40;
const FOLDER_RE = /^\d{1,3}$/;
const FETCH_TIMEOUT_MS = 15_000;
const SITE_REFERER = "https://titan.tf/";

const cache = new Map<string, Uint8Array>();

function remember(key: string, bytes: Uint8Array) {
	cache.delete(key);
	cache.set(key, bytes);
	while (cache.size > CACHE_ENTRIES) {
		const oldest = cache.keys().next().value;
		if (oldest === undefined) {
			break;
		}
		cache.delete(oldest);
	}
}

const notFound = () =>
	new Response("Not found", {
		headers: { "Cache-Control": "public, max-age=60" },
		status: 404,
	});

async function load(folder: number, path: string): Promise<Uint8Array | null> {
	const key = `${folder}/${path}`;
	const hit = cache.get(key);
	if (hit) {
		remember(key, hit);
		return hit;
	}
	const response = await fetch(fastDlSoundUrl(folder, path), {
		headers: { Referer: SITE_REFERER },
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
	});
	if (!response.ok) {
		return null;
	}
	const packed = new Uint8Array(await response.arrayBuffer());
	if (packed.length > MAX_PACKED) {
		return null;
	}
	const bytes = bunzip2(packed, MAX_UNPACKED);
	remember(key, bytes);
	return bytes;
}

/** Whether `path` in folder `rawFolder` is a file the site may serve. */
export function servableSound(
	rawFolder: string,
	path: string
): { folder: number; path: string } | null {
	const folder = Number(rawFolder);
	if (!(FOLDER_RE.test(rawFolder) && ITEM_SOUND_FOLDERS.has(folder))) {
		return null;
	}
	if (isPackFile(folder, path)) {
		return { folder, path };
	}
	const name = path.endsWith(".mp3") ? path.slice(0, -4) : "";
	return isItemSoundName(name) ? { folder, path } : null;
}

/** GET handler body: the unpacked file, or 404 / 502. */
export async function serveItemSound(
	rawFolder: string,
	path: string
): Promise<Response> {
	const file = servableSound(rawFolder, path);
	if (!file) {
		return notFound();
	}
	try {
		const bytes = await load(file.folder, file.path);
		if (!bytes) {
			return notFound();
		}
		return new Response(new Uint8Array(bytes), {
			headers: {
				"Cache-Control": "public, max-age=86400, s-maxage=604800",
				"Content-Length": String(bytes.length),
				"Content-Security-Policy": "default-src 'none'; sandbox",
				"Content-Type": file.path.endsWith(".wav") ? "audio/wav" : "audio/mpeg",
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch {
		return new Response("The sound could not be loaded.", { status: 502 });
	}
}
