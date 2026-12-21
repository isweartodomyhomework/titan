// Link cards on posts (#237): the server reads the head of a linked page
// and answers its title, description, site and picture. The page and the
// picture are both fetched through the news fetcher's SSRF guard (every DNS
// answer public, socket pinned to the vetted address, each of at most 3
// redirects checked again) with the link rules of ./guard.ts. Answers are
// kept in memory: a card for a day, a page with nothing to show for an hour.
// There is no image proxy on the site, so the picture is checked here (it
// must really be a PNG, JPEG, GIF or WebP on a public https address) and the
// browser loads it from its own address.

import { lookup as dnsLookup } from "node:dns/promises";
import type { LinkCard } from "@hype/contracts/link-cards";
import { cardDomain } from "@hype/contracts/link-cards";

import {
	type FetchDeps,
	type FetchRequest,
	type FetchResult,
	guardedFetch,
} from "../news/fetch";
import { isPublicAddress } from "../news/net-guard";
import { assertLinkFetchable, parseLinkUrl } from "./guard";
import { pictureInfo, pictureType } from "./image-size";
import { cardLayout, decodePage, type LinkMeta, parseLinkMeta } from "./parse";

/** Bounds of one preview. Security limits, not product settings. */
export const PAGE_MAX_BYTES = 1024 * 1024;
export const PAGE_TIMEOUT_MS = 5000;
/** Enough of a picture to read its type and size. */
export const PICTURE_HEAD_BYTES = 128 * 1024;
export const PICTURE_TIMEOUT_MS = 4000;
export const CARD_TTL_MS = 24 * 3_600_000;
export const MISS_TTL_MS = 3_600_000;
export const CACHE_MAX = 2000;

const USER_AGENT =
	"Mozilla/5.0 (compatible; TitanLinkPreview/1.0; +https://titan.tf)";
const HTML_TYPE_RE = /^\s*(?:text\/html|application\/xhtml\+xml)\b/i;

export const linkFetchDeps: FetchDeps = {
	checkUrl: assertLinkFetchable,
	isAllowedAddress: isPublicAddress,
	resolve: (host) => dnsLookup(host, { all: true, verbatim: true }),
};

export interface LinkCardDeps {
	fetch: (req: FetchRequest) => Promise<FetchResult>;
	now: () => number;
}

const defaultDeps: LinkCardDeps = {
	fetch: (req) => guardedFetch(req, linkFetchDeps),
	now: Date.now,
};

const bodyOf = (result: FetchResult) => (result.notModified ? null : result);

/** The page's head as the card's text and picture address, or null. */
async function readPage(
	url: string,
	deps: LinkCardDeps
): Promise<LinkMeta | null> {
	const page = bodyOf(
		await deps.fetch({
			accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
			maxBytes: PAGE_MAX_BYTES,
			timeoutMs: PAGE_TIMEOUT_MS,
			truncate: true,
			until: "</head>",
			url,
			userAgent: USER_AGENT,
		})
	);
	if (!(page && HTML_TYPE_RE.test(page.contentType))) {
		return null;
	}
	return parseLinkMeta(decodePage(page.body, page.contentType), page.url);
}

/** The picture's real size when it is one, else null (the card goes without). */
async function checkPicture(
	url: string,
	deps: LinkCardDeps
): Promise<{ height: number | null; width: number | null } | null> {
	try {
		const picture = bodyOf(
			await deps.fetch({
				accept: "image/webp,image/png,image/jpeg,image/gif;q=0.9",
				maxBytes: PICTURE_HEAD_BYTES,
				timeoutMs: PICTURE_TIMEOUT_MS,
				truncate: true,
				url,
				userAgent: USER_AGENT,
			})
		);
		if (!(picture && pictureType(picture.body))) {
			return null;
		}
		const info = pictureInfo(picture.body);
		return info
			? { height: info.height, width: info.width }
			: { height: null, width: null };
	} catch {
		return null;
	}
}

/** Builds the card for `url` (already checked by parseLinkUrl), or null. */
export async function buildLinkCard(
	url: string,
	deps: LinkCardDeps = defaultDeps
): Promise<LinkCard | null> {
	const meta = await readPage(url, deps);
	if (!(meta && (meta.title || meta.description))) {
		return null;
	}
	const size = meta.image ? await checkPicture(meta.image, deps) : null;
	const image =
		meta.image && size
			? {
					height: size.height ?? meta.imageHeight,
					url: meta.image,
					width: size.width ?? meta.imageWidth,
				}
			: null;
	const domain = cardDomain(url);
	return {
		description: meta.description,
		domain,
		image,
		layout: cardLayout(image, meta.largeImage),
		siteName: meta.siteName,
		title: meta.title || meta.siteName || domain,
		url,
	};
}

interface Entry {
	card: LinkCard | null;
	expires: number;
}

/**
 * A card cache: a map kept in insertion order, oldest out first past
 * `CACHE_MAX`; one fetch per address at a time.
 */
export function createLinkCards(deps: LinkCardDeps = defaultDeps) {
	const cache = new Map<string, Entry>();
	const pending = new Map<string, Promise<LinkCard | null>>();

	const remember = (key: string, card: LinkCard | null) => {
		cache.delete(key);
		cache.set(key, {
			card,
			expires: deps.now() + (card ? CARD_TTL_MS : MISS_TTL_MS),
		});
		while (cache.size > CACHE_MAX) {
			const oldest = cache.keys().next().value;
			if (oldest === undefined) {
				break;
			}
			cache.delete(oldest);
		}
	};

	return {
		/**
		 * The card for a posted address, or null when it may not be read, could
		 * not be read, or has nothing to show. Never throws for a bad page.
		 */
		cardFor(raw: string): Promise<LinkCard | null> {
			let key: string;
			try {
				const url = parseLinkUrl(raw);
				url.hash = "";
				key = url.href;
			} catch {
				return Promise.resolve(null);
			}
			const hit = cache.get(key);
			if (hit && hit.expires > deps.now()) {
				return Promise.resolve(hit.card);
			}
			const running = pending.get(key);
			if (running) {
				return running;
			}
			const job = buildLinkCard(key, deps)
				.catch(() => null)
				.then((card) => {
					remember(key, card);
					return card;
				})
				.finally(() => pending.delete(key));
			pending.set(key, job);
			return job;
		},
		/** Cards kept now (tests). */
		size: () => cache.size,
	};
}

/** The process's card cache. */
export const linkCards = createLinkCards();
