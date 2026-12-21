// IndexNow (https://www.indexnow.org): tells Bing, Yandex and the other
// participating engines which URLs changed. The key file is served at
// /<key>.txt from apps/web/public; scripts/indexnow.ts sends the sitemap's
// URLs with it.

/** The site's IndexNow key (32 hex digits; public by design). */
export const INDEXNOW_KEY = "3c5e4761ad52827aa514dbaa20d58fb7";

/** The shared endpoint; it forwards to every participating engine. */
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/** Most URLs one submission may carry. */
export const INDEXNOW_BATCH = 10_000;

/** The host every submitted URL must be on. */
export const INDEXNOW_HOST = "titan.tf";

/** Where the engines read the key back. */
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;

/** One POST body of the IndexNow JSON API. */
export interface IndexNowBody {
	host: string;
	key: string;
	keyLocation: string;
	urlList: string[];
}

/**
 * The submissions for `urls`: only URLs on INDEXNOW_HOST (an engine rejects
 * the whole batch otherwise), each once, at most INDEXNOW_BATCH per body.
 */
export function indexNowBodies(urls: readonly string[]): IndexNowBody[] {
	const own = [
		...new Set(
			urls.filter((url) => {
				try {
					return new URL(url).host === INDEXNOW_HOST;
				} catch {
					return false;
				}
			})
		),
	];
	const bodies: IndexNowBody[] = [];
	for (let start = 0; start < own.length; start += INDEXNOW_BATCH) {
		bodies.push({
			host: INDEXNOW_HOST,
			key: INDEXNOW_KEY,
			keyLocation: INDEXNOW_KEY_LOCATION,
			urlList: own.slice(start, start + INDEXNOW_BATCH),
		});
	}
	return bodies;
}
