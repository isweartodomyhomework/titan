/** Small text helpers for the share cards and their alt text. Pure. */

const NUMBER = new Intl.NumberFormat("en-US");
const HEX_COLOR = /^#?([0-9a-f]{6})$/i;
const WHITESPACE = /\s+/g;
const TRAILING_PUNCTUATION = /[\s,;:.-]+$/;

/** 1126 -> "1,126". */
export const formatCount = (n: number): string => NUMBER.format(Math.round(n));

/** "1 owner", "2 owners", "2 replies". */
export const countOf = (n: number, one: string, many = `${one}s`): string =>
	`${formatCount(n)} ${n === 1 ? one : many}`;

/** A six-digit hex colour as CSS ("4286f4" -> "#4286f4"), else null. */
export function hexColor(value: string | null | undefined): string | null {
	const match = HEX_COLOR.exec((value ?? "").trim());
	return match ? `#${match[1]?.toLowerCase()}` : null;
}

/**
 * `text` on one line, cut on a word boundary to at most `max` characters
 * with an ellipsis. Card titles are also clamped by lines when drawn; this
 * keeps a very long title from being laid out in full first.
 */
export function clampText(text: string, max: number): string {
	const flat = text.replace(WHITESPACE, " ").trim();
	if (flat.length <= max) {
		return flat;
	}
	const cut = flat.slice(0, max - 1);
	// The cut falls between two words: keep every word before it.
	const space = flat[max - 1] === " " ? cut.length : cut.lastIndexOf(" ");
	return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(TRAILING_PUNCTUATION, "")}…`;
}
