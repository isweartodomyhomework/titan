/*
 * A text box whose value the page holds ("controlled") without the page
 * writing to the box while someone types in it.
 *
 * React writes a controlled box's value (and its value attribute) back after
 * every key. Desktop browsers keep the caret through that, but the game's
 * MOTD panel puts it back at the start, so "the" came out "eht" (#988). A box
 * that only takes writes when the page's value really differs from what is
 * in it (a reset, a pick from a list, a hex code upper-cased) keeps the caret
 * in every browser, and those writes put the caret back where it was.
 */

/** The parts of an <input> or <textarea> the sync reads and writes. */
export interface SteadyBox {
	ownerDocument: { activeElement: unknown };
	selectionEnd: number | null;
	setSelectionRange: (start: number, end: number) => void;
	type: string;
	value: string;
}

/** Types that show text and take a caret (email and number have no caret API). */
const CARET_TYPES: ReadonlySet<string> = new Set([
	"password",
	"search",
	"tel",
	"text",
	"textarea",
	"url",
]);

/** Text-like input types the steady value is for; others stay plain controlled. */
const STEADY_TYPES: ReadonlySet<string> = new Set([...CARET_TYPES, "email"]);

/** Whether a box of this `type` prop takes the steady value. */
export const isSteadyType = (type: string | undefined): boolean =>
	type === undefined || STEADY_TYPES.has(type);

/** A controlled value as the box shows it. */
export const textOf = (value: unknown): string =>
	value === undefined || value === null ? "" : String(value);

/**
 * Where the caret goes when `typed` is rewritten to `next` under it: the same
 * distance from the end, so a letter typed mid-word stays where it went in,
 * also when a "#" in front was taken out.
 */
export function caretAfterRewrite(
	typed: string,
	next: string,
	caret: number
): number {
	const fromEnd = Math.max(0, typed.length - caret);
	return Math.max(0, Math.min(next.length, next.length - fromEnd));
}

/** The caret end of a focused box, or null when it has none or is not focused. */
function caretOf(box: SteadyBox): number | null {
	if (box.ownerDocument.activeElement !== box || !CARET_TYPES.has(box.type)) {
		return null;
	}
	try {
		return box.selectionEnd;
	} catch {
		return null;
	}
}

/**
 * Writes `next` into the box only when it differs from what the box shows,
 * keeping the caret of a focused box. Returns whether it wrote.
 */
export function syncSteadyBox(box: SteadyBox, next: string): boolean {
	if (box.value === next) {
		return false;
	}
	const typed = box.value;
	const caret = caretOf(box);
	box.value = next;
	if (caret !== null) {
		const at = caretAfterRewrite(typed, next, caret);
		try {
			box.setSelectionRange(at, at);
		} catch {
			// A box that changed type under us: the browser's caret stands.
		}
	}
	return true;
}
