// Parses KeyValues text into a KvDocument. Accepts what the game accepts:
// #base and #include lines before the root, several roots, quoted or bare
// tokens, a [condition] after a value or between a key and its block.

import type { KvDirective, KvDocument, KvPair } from "./model";
import {
	type Token,
	type TokenizeOptions,
	tokenize,
	VdfSyntaxError,
} from "./tokens";

const DIRECTIVES: Record<string, KvDirective["kind"]> = {
	"#base": "base",
	"#include": "include",
};

export interface ParseOptions extends TokenizeOptions {
	/** Keep where every pair stands in the text (KvPair.at), for edits in place. */
	spans?: boolean;
}

class Reader {
	readonly spans: boolean;
	readonly #tokens: Token[];
	#index = 0;

	constructor(tokens: Token[], spans: boolean) {
		this.#tokens = tokens;
		this.spans = spans;
	}

	/** Where the last token taken ends. */
	end(): number {
		return this.#tokens[this.#index - 1]?.end ?? 0;
	}

	peek(): Token | undefined {
		return this.#tokens[this.#index];
	}

	next(): Token | undefined {
		const token = this.#tokens[this.#index];
		this.#index += 1;
		return token;
	}

	lastLine(): number {
		return this.#tokens.at(-1)?.line ?? 1;
	}
}

function takeCondition(reader: Reader): string | undefined {
	const token = reader.peek();
	if (token?.kind !== "condition") {
		return;
	}
	reader.next();
	return token.value;
}

/** Reads the pairs of one block, up to and including its closing brace. */
function readPairs(reader: Reader): KvPair[] {
	const pairs: KvPair[] = [];
	for (let token = reader.next(); token; token = reader.next()) {
		if (token.kind === "close") {
			return pairs;
		}
		if (token.kind !== "string") {
			throw new VdfSyntaxError(`Expected a key, got ${token.kind}`, token.line);
		}
		pairs.push(readPair(reader, token));
	}
	throw new VdfSyntaxError("Missing }", reader.lastLine());
}

function readPair(
	reader: Reader,
	keyToken: Extract<Token, { kind: "string" }>
): KvPair {
	const { start, value: key } = keyToken;
	const keyCondition = takeCondition(reader);
	const token = reader.next();
	if (token?.kind !== "open" && token?.kind !== "string") {
		throw new VdfSyntaxError(
			`Key "${key}" has no value`,
			(token ?? keyToken).line
		);
	}
	const value = token.kind === "open" ? readPairs(reader) : token.value;
	const valueEnd = reader.end();
	const condition = keyCondition ?? takeCondition(reader);
	return {
		...(condition ? { condition } : {}),
		...(reader.spans
			? { at: { end: reader.end(), start, valueEnd, valueStart: token.start } }
			: {}),
		key,
		value,
	};
}

export function parseVdf(text: string, options: ParseOptions = {}): KvDocument {
	const reader = new Reader(tokenize(text, options), options.spans ?? false);
	const directives: KvDirective[] = [];
	const pairs: KvPair[] = [];
	for (let token = reader.next(); token; token = reader.next()) {
		if (token.kind !== "string") {
			throw new VdfSyntaxError(`Expected a key, got ${token.kind}`, token.line);
		}
		const kind = token.quoted
			? undefined
			: DIRECTIVES[token.value.toLowerCase()];
		if (!kind) {
			pairs.push(readPair(reader, token));
			continue;
		}
		const path = reader.next();
		if (path?.kind !== "string") {
			throw new VdfSyntaxError(`#${kind} needs a path`, token.line);
		}
		directives.push({ kind, path: path.value });
	}
	return { directives, pairs };
}
