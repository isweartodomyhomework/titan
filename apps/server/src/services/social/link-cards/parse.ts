// What a page says about itself (#237): the Open Graph and Twitter card tags
// of its head, with <title> and the meta description as fallbacks. Pure, no
// network: the caller fetched the head (./index.ts). Text is decoded, tidied
// and cut to the card's limits; it is drawn as text, never as HTML.
import { decodeEntities } from "@hype/contracts/html-text";
import {
	LINK_CARD_DESCRIPTION_MAX,
	LINK_CARD_LARGE_MIN_WIDTH,
	LINK_CARD_SITE_NAME_MAX,
	LINK_CARD_TITLE_MAX,
	LINK_CARD_URL_MAX,
	type LinkCardLayout,
} from "@hype/contracts/link-cards";

export interface LinkMeta {
	description: string;
	/** An https picture address from the tags (not checked yet). */
	image: string | null;
	/** Size the tags claim for the picture (the picture itself wins). */
	imageHeight: number | null;
	imageWidth: number | null;
	/** The page asks for a large picture (`twitter:card` summary_large_image). */
	largeImage: boolean;
	siteName: string | null;
	title: string;
}

const HEAD_END_RE = /<\/head\s*>|<body[\s>]/i;
const COMMENT_RE = /<!--[\s\S]*?-->/g;
const SCRIPT_RE =
	/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const META_RE = /<meta\b([^>]*)>/gi;
const TITLE_RE = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i;
const ATTR_RE =
	/([a-zA-Z_:][\w:.-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const TAG_RE = /<[^>]*>/g;
const SPACE_RE = /\s+/g;
const CHARSET_RE = /charset\s*=\s*["']?([\w-]+)/i;
const DIGITS_RE = /^\d{1,5}$/;
const CUT_AT_SPACE_RE = /\s+\S*$/;
const LATIN1_LABELS = new Set([
	"ascii",
	"cp1252",
	"iso-8859-1",
	"iso8859-1",
	"latin1",
	"us-ascii",
	"windows-1252",
]);

/** The part of the page that holds its tags (the head, comments and scripts out). */
function headOf(html: string): string {
	const tags = html.replace(COMMENT_RE, "").replace(SCRIPT_RE, "");
	const end = tags.search(HEAD_END_RE);
	return end >= 0 ? tags.slice(0, end) : tags;
}

function attributesOf(raw: string): Map<string, string> {
	const out = new Map<string, string>();
	for (const match of raw.matchAll(ATTR_RE)) {
		const name = (match[1] ?? "").toLowerCase();
		if (name && !out.has(name)) {
			out.set(name, match[2] ?? match[3] ?? match[4] ?? "");
		}
	}
	return out;
}

/** Decoded, single-spaced text cut to `max` characters at a word. */
export function cleanMetaText(raw: string, max: number): string {
	const text = decodeEntities(raw.replace(TAG_RE, " "))
		.replace(SPACE_RE, " ")
		.trim();
	if (text.length <= max) {
		return text;
	}
	const cut = [...text].slice(0, max - 1).join("");
	const atWord = cut.replace(CUT_AT_SPACE_RE, "");
	return `${atWord.length > max / 2 ? atWord : cut}…`;
}

/** Every `property`/`name` → `content` of the head's meta tags (first wins). */
function metaTags(head: string): Map<string, string> {
	const out = new Map<string, string>();
	for (const match of head.matchAll(META_RE)) {
		const attrs = attributesOf(match[1] ?? "");
		const key = (attrs.get("property") ?? attrs.get("name") ?? "")
			.trim()
			.toLowerCase();
		const content = attrs.get("content");
		if (key && content !== undefined && !out.has(key)) {
			out.set(key, content);
		}
	}
	return out;
}

const pixels = (raw: string | undefined): number | null => {
	const value = raw?.trim() ?? "";
	if (!DIGITS_RE.test(value)) {
		return null;
	}
	const n = Number(value);
	return n > 0 ? n : null;
};

/**
 * An https picture address resolved against the page, or null. Plain http
 * pictures are left out: the site's pages are https only.
 */
function pictureUrl(raw: string | undefined, pageUrl: string): string | null {
	const value = decodeEntities(raw?.trim() ?? "");
	if (!value || value.length > LINK_CARD_URL_MAX) {
		return null;
	}
	try {
		const url = new URL(value, pageUrl);
		return url.protocol === "https:" &&
			!url.username &&
			!url.password &&
			url.href.length <= LINK_CARD_URL_MAX
			? url.href
			: null;
	} catch {
		return null;
	}
}

const firstOf = (tags: Map<string, string>, keys: string[]) => {
	for (const key of keys) {
		const value = tags.get(key)?.trim();
		if (value) {
			return value;
		}
	}
	return "";
};

/** The card's text and picture as the page's head describes them. */
export function parseLinkMeta(html: string, pageUrl: string): LinkMeta {
	const head = headOf(html);
	const tags = metaTags(head);
	const title = cleanMetaText(
		firstOf(tags, ["og:title", "twitter:title"]) ||
			(head.match(TITLE_RE)?.[1] ?? ""),
		LINK_CARD_TITLE_MAX
	);
	const description = cleanMetaText(
		firstOf(tags, ["og:description", "twitter:description", "description"]),
		LINK_CARD_DESCRIPTION_MAX
	);
	const siteName = cleanMetaText(
		firstOf(tags, ["og:site_name", "application-name"]),
		LINK_CARD_SITE_NAME_MAX
	);
	const image =
		pictureUrl(tags.get("og:image:secure_url"), pageUrl) ??
		pictureUrl(tags.get("og:image"), pageUrl) ??
		pictureUrl(tags.get("og:image:url"), pageUrl) ??
		pictureUrl(tags.get("twitter:image"), pageUrl) ??
		pictureUrl(tags.get("twitter:image:src"), pageUrl);
	return {
		description,
		image,
		imageHeight: image ? pixels(tags.get("og:image:height")) : null,
		imageWidth: image ? pixels(tags.get("og:image:width")) : null,
		largeImage:
			(tags.get("twitter:card") ?? "").trim().toLowerCase() ===
			"summary_large_image",
		siteName: siteName || null,
		title,
	};
}

/** The character set a page names in its head (`<meta charset>`), if any. */
export function headCharset(bytes: Uint8Array): string | null {
	const ascii = Buffer.from(
		bytes.buffer,
		bytes.byteOffset,
		Math.min(bytes.length, 4096)
	).toString("latin1");
	for (const match of ascii.matchAll(META_RE)) {
		const found = CHARSET_RE.exec(match[1] ?? "")?.[1];
		if (found) {
			return found;
		}
	}
	return null;
}

/** The page's text from its bytes: the header's charset, else the head's, else UTF-8. */
export function decodePage(bytes: Uint8Array, contentType: string): string {
	const label = (
		CHARSET_RE.exec(contentType)?.[1] ??
		headCharset(bytes) ??
		"utf-8"
	).toLowerCase();
	try {
		// Any label the page names: an unknown one throws and falls through.
		return new TextDecoder(
			label as ConstructorParameters<typeof TextDecoder>[0]
		).decode(bytes);
	} catch {
		// A runtime without that table: Latin-1 pages still read right.
		return LATIN1_LABELS.has(label)
			? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString(
					"latin1"
				)
			: new TextDecoder("utf-8").decode(bytes);
	}
}

/**
 * Large: a picture at least LINK_CARD_LARGE_MIN_WIDTH wide and wider than
 * tall (or, size unknown, a page that asks for a large card). Compact: any
 * other picture. Text: no picture.
 */
export function cardLayout(
	image: { height: number | null; width: number | null } | null,
	largeImage: boolean
): LinkCardLayout {
	if (!image) {
		return "text";
	}
	const { height, width } = image;
	if (width !== null && height !== null) {
		return width >= LINK_CARD_LARGE_MIN_WIDTH && width > height
			? "large"
			: "compact";
	}
	return largeImage ? "large" : "compact";
}
