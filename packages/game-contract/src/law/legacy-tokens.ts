// Lexical pieces of the legacy LAW grammar (titan/law/function.sp
// `Client_CheckLaw`, `Law_CheckLocal`): comma-separated tokens with
// `;`-separated arguments, the suffixes `!SELF`, `!ENEMY`, `!NOT`, the match
// markers `*` (contains) and `#` (case-sensitive), and the comparison flags
// `e|m|l` (equal, at least, at most). The parser composes these readers.
import type { Compare } from "./filter-schema";

const COMPARE_OPS: Record<string, Compare["op"]> = {
	e: "eq",
	l: "lte",
	m: "gte",
};

/** `<value>;<flag>` as a comparison; null when the flag or the number is invalid. */
export function parseCompare(
	value: string | undefined,
	flag: string | undefined
): Compare | null {
	const op = COMPARE_OPS[(flag ?? "").trim()];
	const text = (value ?? "").trim();
	const n = Number(text);
	return op && text !== "" && Number.isFinite(n) ? { op, value: n } : null;
}

/** A whole number of 0 or more; null when the argument is missing or anything else. */
export function countArg(raw: string | undefined): number | null {
	const text = (raw ?? "").trim();
	const n = Number(text);
	return text !== "" && Number.isInteger(n) && n >= 0 ? n : null;
}

/** The text without its `!NOT` / `!ENEMY` / `!SELF` suffixes, trimmed. */
export const stripSideSuffixes = (raw: string | undefined): string =>
	(raw ?? "")
		.replaceAll("!NOT", "")
		.replaceAll("!ENEMY", "")
		.replaceAll("!SELF", "")
		.trim();

export interface MatchMarkers {
	caseSensitive: boolean;
	match: "contains" | "exact";
	/** The text without its markers, trimmed. */
	text: string;
}

/** Read the `#` (case-sensitive) and `*` (contains) markers of a name or map token. */
export function parseMatchMarkers(raw: string): MatchMarkers {
	return {
		caseSensitive: raw.includes("#"),
		match: raw.includes("*") ? "contains" : "exact",
		text: raw.replaceAll("#", "").replaceAll("*", "").trim(),
	};
}
