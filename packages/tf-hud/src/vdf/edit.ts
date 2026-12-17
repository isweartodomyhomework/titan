// Changes a KeyValues file in place: a changed value replaces the old one
// where it stands, a key the file lacks goes at the end of its block, and
// every other byte (comments, spacing, order, conditions) stays.

import { holdsOn, PLATFORMS } from "./merge";
import { isBlock, type KvPair, sameKey } from "./model";
import { parseVdf } from "./parse";
import { quote } from "./write";

/** New text for one stretch of the old text; `start === end` inserts. */
export interface Splice {
	end: number;
	start: number;
	text: string;
}

const BLANK = /^[ \t]*$/;

/** The text with every splice applied; splices at one place keep their order. */
export function applySplices(text: string, splices: readonly Splice[]): string {
	const ordered = [...splices].sort((a, b) => a.start - b.start);
	let out = "";
	let at = 0;
	for (const splice of ordered) {
		out += text.slice(at, splice.start) + splice.text;
		at = splice.end;
	}
	return out + text.slice(at);
}

/** The line ending a file uses. */
export function newlineOf(text: string): string {
	return text.includes("\r\n") || !text.includes("\n") ? "\r\n" : "\n";
}

function lineStart(text: string, at: number): number {
	return text.lastIndexOf("\n", at - 1) + 1;
}

/** The lines of new pairs, in the spacing TF2's own files use. */
function lines(pairs: readonly KvPair[], indent: string): string[] {
	return pairs.flatMap(({ key, value }) => {
		const name = `${indent}${quote(key, false)}`;
		return typeof value === "string"
			? [`${name}\t\t${quote(value, false)}`]
			: [name, `${indent}{`, ...lines(value, `${indent}\t`), `${indent}}`];
	});
}

/**
 * Where lines go at the end of a block whose } is at `close`, and the indent
 * of the } there; undefined when the } shares its line with a pair.
 */
export function endOfBlock(
	text: string,
	close: number
): { at: number; indent: string } | undefined {
	const at = lineStart(text, close);
	const indent = text.slice(at, close);
	return BLANK.test(indent) ? { at, indent } : undefined;
}

class Editor {
	readonly splices: Splice[] = [];
	readonly #newline: string;
	readonly #text: string;

	constructor(text: string) {
		this.#text = text;
		this.#newline = newlineOf(text);
	}

	#insert(block: KvPair, pairs: readonly KvPair[]): void {
		if (!(block.at && isBlock(block)) || pairs.length === 0) {
			return;
		}
		const close = block.at.valueEnd - 1;
		const end = endOfBlock(this.#text, close);
		if (!end) {
			const text = lines(pairs, "").join(" ");
			this.splices.push({ end: close, start: close, text: `${text} ` });
			return;
		}
		const first = block.value[0]?.at?.start;
		const before =
			first === undefined
				? undefined
				: this.#text.slice(lineStart(this.#text, first), first);
		const indent =
			before !== undefined && BLANK.test(before) ? before : `${end.indent}\t`;
		this.splices.push({
			end: end.at,
			start: end.at,
			text: lines(pairs, indent)
				.map((line) => `${line}${this.#newline}`)
				.join(""),
		});
	}

	#replace(pair: KvPair, value: string): void {
		if (pair.at && pair.value !== value) {
			this.splices.push({
				end: pair.at.valueEnd,
				start: pair.at.valueStart,
				text: quote(value, false),
			});
		}
	}

	/**
	 * Applies the changes to one block. The game takes the first of two pairs
	 * with one key, but a panel listed twice is set twice, so a value is changed
	 * wherever it stands and added only where the game reads it first.
	 */
	block(target: KvPair, changes: readonly KvPair[], add: boolean): void {
		if (!isBlock(target)) {
			return;
		}
		const missing: KvPair[] = [];
		for (const change of changes) {
			const found = target.value.filter(
				(pair) =>
					sameKey(pair.key, change.key) && isBlock(pair) === isBlock(change)
			);
			const firsts = PLATFORMS.map((platform) =>
				found.find((pair) => holdsOn(pair.condition, platform))
			);
			for (const pair of found) {
				if (!PLATFORMS.some((name) => holdsOn(pair.condition, name))) {
					continue;
				}
				if (isBlock(change)) {
					this.block(pair, change.value, add && firsts.includes(pair));
				} else if (typeof change.value === "string") {
					this.#replace(pair, change.value);
				}
			}
			if (add && firsts.includes(undefined)) {
				missing.push(change);
			}
		}
		this.#insert(target, missing);
	}
}

/**
 * A file's text with the changes (pairs of its root block) written into it.
 * A file of only #base lines gets a root block with this name.
 */
export function editVdf(
	text: string,
	changes: readonly KvPair[],
	rootName: string
): string {
	const root = parseVdf(text, { spans: true }).pairs.find(isBlock);
	if (!root) {
		const newline = newlineOf(text);
		const gap = text === "" || text.endsWith("\n") ? "" : newline;
		const added = lines([{ key: rootName, value: [...changes] }], "");
		return `${text}${gap}${added.map((line) => `${line}${newline}`).join("")}`;
	}
	const editor = new Editor(text);
	editor.block(root, changes, true);
	return applySplices(text, editor.splices);
}

/** The whole line around a stretch when nothing else is on it, else the stretch. */
export function wholeLine(
	text: string,
	start: number,
	end: number
): { end: number; start: number } {
	const from = lineStart(text, start);
	const newline = text.indexOf("\n", end);
	const to = newline === -1 ? text.length : newline + 1;
	const alone =
		BLANK.test(text.slice(from, start)) && text.slice(end, to).trim() === "";
	return alone ? { end: to, start: from } : { end, start };
}
