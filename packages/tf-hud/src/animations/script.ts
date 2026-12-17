// HUD animation scripts (scripts/hudanimations_*.txt): a list of events, each
// a list of one line commands such as `Animate Panel FgColor "Red" Linear 0 0.2`.
// The game reads them with the same tokenizer as KeyValues, one command per
// line, so the reader reuses the VDF tokens and groups them by line.

import { conditionHolds, type Platform } from "../vdf/merge";
import { sameKey } from "../vdf/model";
import { type Token, tokenize, VdfSyntaxError } from "../vdf/tokens";

/** Where something stands in the text of its file. */
export interface TextSpan {
	end: number;
	start: number;
}

export interface AnimCommand {
	/** The command and its arguments: ["Animate", "Panel", "Alpha", "255", ...]. */
	args: string[];
	/** Only when parsed with `spans`: the command without its line. */
	at?: TextSpan;
	condition?: string;
}

export interface AnimEvent {
	/** Only when parsed with `spans`: from the event keyword past its }. */
	at?: TextSpan;
	commands: AnimCommand[];
	/** Platform condition on the event line, like "$WIN32". */
	condition?: string;
	name: string;
}

type StringToken = Extract<Token, { kind: "string" }>;

function openCommand(token: StringToken, spans: boolean): AnimCommand {
	const at = { end: token.end, start: token.start };
	return { args: [token.value], ...(spans ? { at } : {}) };
}

/** Adds the next word or the condition of a command. */
function growCommand(
	command: AnimCommand,
	token: Extract<Token, { value: string }>
): void {
	if (token.kind === "condition") {
		command.condition = token.value;
	} else {
		command.args.push(token.value);
	}
	if (command.at) {
		command.at.end = token.end;
	}
}

function readCommands(
	tokens: Token[],
	start: number,
	spans: boolean
): [AnimCommand[], number] {
	const commands: AnimCommand[] = [];
	let index = start;
	let current: AnimCommand | undefined;
	let line = -1;
	for (; index < tokens.length; index += 1) {
		const token = tokens[index] as Token;
		if (token.kind === "close") {
			return [commands, index + 1];
		}
		if (token.kind === "open") {
			throw new VdfSyntaxError("Unexpected { inside an event", token.line);
		}
		if (token.kind === "condition") {
			if (!current) {
				throw new VdfSyntaxError("Condition before any command", token.line);
			}
			growCommand(current, token);
			continue;
		}
		if (current && token.line === line) {
			growCommand(current, token);
			continue;
		}
		current = openCommand(token, spans);
		({ line } = token);
		commands.push(current);
	}
	throw new VdfSyntaxError(
		"Missing } after an event",
		tokens.at(-1)?.line ?? 1
	);
}

export function parseAnimations(
	text: string,
	{ spans = false }: { spans?: boolean } = {}
): AnimEvent[] {
	const tokens = tokenize(text);
	const events: AnimEvent[] = [];
	let index = 0;
	while (index < tokens.length) {
		const keyword = tokens[index] as Token;
		const name = tokens[index + 1];
		if (
			keyword.kind !== "string" ||
			!sameKey(keyword.value, "event") ||
			name?.kind !== "string"
		) {
			throw new VdfSyntaxError("Expected: event <name> {", keyword.line);
		}
		index += 2;
		const marker = tokens[index];
		const condition = marker?.kind === "condition" ? marker.value : undefined;
		if (condition !== undefined) {
			index += 1;
		}
		if (tokens[index]?.kind !== "open") {
			throw new VdfSyntaxError(`Event ${name.value} has no {`, name.line);
		}
		const [commands, next] = readCommands(tokens, index + 1, spans);
		events.push({
			...(spans
				? {
						at: {
							end: (tokens[next - 1] as Token).end,
							start: keyword.start,
						},
					}
				: {}),
			commands,
			...(condition === undefined ? {} : { condition }),
			name: (name as StringToken).value,
		});
		index = next;
	}
	return events;
}

const BARE = /^[^\s"{}[\]]+$/;

function formatArg(arg: string): string {
	if (arg.includes('"')) {
		throw new Error(`Animation argument cannot hold a quote: ${arg}`);
	}
	return BARE.test(arg) ? arg : `"${arg}"`;
}

export function writeCommand(command: AnimCommand): string {
	const suffix = command.condition ? ` [${command.condition}]` : "";
	return `${command.args.map(formatArg).join("\t")}${suffix}`;
}

export function writeAnimations(events: readonly AnimEvent[]): string {
	const out: string[] = [];
	for (const event of events) {
		const condition = event.condition ? ` [${event.condition}]` : "";
		out.push(`event ${formatArg(event.name)}${condition}`, "{");
		for (const command of event.commands) {
			out.push(`\t${writeCommand(command)}`);
		}
		out.push("}", "");
	}
	return out.join("\r\n");
}

/**
 * The definition the game uses: the first one, across files read in manifest
 * order, whose condition holds on this platform.
 */
export function findEvent(
	files: readonly AnimEvent[][],
	name: string,
	platform: Platform = "windows"
): AnimEvent | undefined {
	for (const events of files) {
		const found = events.find(
			(event) =>
				sameKey(event.name, name) &&
				(!event.condition || conditionHolds(event.condition, platform))
		);
		if (found) {
			return found;
		}
	}
}
