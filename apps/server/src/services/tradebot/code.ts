// Order codes: "TITAN-XXXX-XXXX" from a 31-symbol alphabet without look-alikes
// (no 0/O, 1/I/L). 31^8 ≈ 8.5e11 combinations; the bot also requires the
// partner SteamID to match, so codes are not guessable credentials. Orders
// made before the rename keep their "HYPE-" code, so both are read.
import { randomInt } from "node:crypto";

export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const GROUP = `[${CODE_ALPHABET}]{4}`;
const BRAND = "TITAN|HYPE";
/** Matches a code anywhere in free text (case-insensitive; dashes/spaces optional). */
export const CODE_IN_TEXT = new RegExp(
	`(${BRAND})[\\s-]?(${GROUP})[\\s-]?(${GROUP})`,
	"gi"
);
const CANONICAL = new RegExp(`^(?:${BRAND})-${GROUP}-${GROUP}$`);

/** "TITAN-" or "HYPE-" with something after it, however mistyped. */
const BRANDED = new RegExp(`\\b(?:${BRAND})\\s*[-_:#]\\s*[A-Z0-9]`, "i");
/** The two groups without the word in front: "K7Q2-M9XA". */
const BARE_GROUPS = /\b(?=[A-Z0-9-]*\d)[A-Z0-9]{3,5}-[A-Z0-9]{3,5}\b/i;
/** One word that mixes letters and digits, about as long as a code. */
const MIXED_WORD = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{7,14}\b/i;

export function generateOrderCode(): string {
	let out = "";
	for (let i = 0; i < 8; i += 1) {
		out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
	}
	return `TITAN-${out.slice(0, 4)}-${out.slice(4)}`;
}

export const isOrderCode = (value: string): boolean => CANONICAL.test(value);

/** Every distinct code mentioned in a trade offer message, canonicalised. */
export function extractOrderCodes(text: string): string[] {
	const found = new Set<string>();
	for (const match of text.toUpperCase().matchAll(CODE_IN_TEXT)) {
		found.add(`${match[1]}-${match[2]}-${match[3]}`);
	}
	return [...found];
}

/**
 * The message holds something its writer may have meant as an order code. Such
 * an offer is never taken as a gift: a mistyped code must cost a new offer,
 * not the items.
 */
export const looksLikeOrderCode = (message: string): boolean =>
	extractOrderCodes(message).length > 0 ||
	BRANDED.test(message) ||
	BARE_GROUPS.test(message) ||
	MIXED_WORD.test(message);
