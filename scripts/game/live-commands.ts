/**
 * Commands of the live server that no titan plugin source registers: stock
 * SourceMod, Ultimate Mapchooser, the third-party plugins and the ported ones
 * the live server runs (titantf/titan#103). They come from the snapshot in
 * docs/game/live-commands/ (read from each plugin's source or docs, see its
 * README), so the site's /commands page lists them next to the commands
 * docs-gen reads from the titan plugins.
 *
 * Each table row is `| `sm_x` | [aliases |] type | flag | description | ...`.
 * Rows of type `server` (console hooks between plugins) are left out; rows of
 * one section with the same type, flag and description are aliases of one
 * command. A player or staff row with no description throws, so the snapshot
 * cannot add a command the page would show without saying what it does.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { CommandSource } from "./commands-site";
import { ROOT } from "./plugin-deps";

export const LIVE_COMMAND_FILES = [
	"docs/game/live-commands/titan.md",
	"docs/game/live-commands/third-party.md",
] as const;

/** The /commands type of the player commands of these plugins. */
export const LIVE_PLAYER_CATEGORY = "More server plugins";

const SECTION_RE = /^## (?<name>.+)$/u;
const NAME_RE = /`(?<name>sm_[^`]+)`/gu;
const FLAG_RE = /`(?<flag>[a-z])`/gu;
const EVERYONE_RE = /^none\b/u;
/** The pipe that opens and the one that closes a table row. */
const EDGE_PIPES_RE = /^\||\|$/gu;

interface Columns {
	aliases: number | null;
	description: number;
	flag: number;
	type: number;
}

/** Column positions from a table header (`Aliases` is in titan.md only). */
function columnsOf(header: string[]): Columns | null {
	const at = (name: string) => header.indexOf(name);
	const [type, flag, description] = [at("Type"), at("Flag"), at("Description")];
	if (at("Command") !== 0 || type < 0 || flag < 0 || description < 0) {
		return null;
	}
	const aliases = at("Aliases");
	return { aliases: aliases < 0 ? null : aliases, description, flag, type };
}

const cellsOf = (line: string) =>
	line
		.trim()
		.replace(EDGE_PIPES_RE, "")
		.split("|")
		.map((c) => c.trim());

const namesIn = (cell: string) =>
	[...cell.matchAll(NAME_RE)].map((m) => m.groups?.name ?? "");

/**
 * Admin flags as docs-gen writes them (`fn`), "" for staff whose flag the
 * plugin sets itself, null for everyone.
 */
function accessOf(type: string, flag: string): string | null {
	if (type === "player" || EVERYONE_RE.test(flag)) {
		return null;
	}
	return [...flag.matchAll(FLAG_RE)].map((m) => m.groups?.flag ?? "").join("");
}

/** Player and staff commands of one snapshot file, aliases merged. */
export function parseLiveCommands(text: string, file: string): CommandSource[] {
	const byKey = new Map<string, CommandSource>();
	let section = "";
	let columns: Columns | null = null;
	for (const line of text.split("\n")) {
		const heading = SECTION_RE.exec(line)?.groups?.name;
		if (heading) {
			section = heading.trim();
			columns = null;
			continue;
		}
		if (!line.startsWith("|")) {
			columns = null;
			continue;
		}
		const cells = cellsOf(line);
		if (!columns) {
			columns = columnsOf(cells);
			continue;
		}
		const [first = ""] = namesIn(cells[0] ?? "");
		const type = cells[columns.type] ?? "";
		if (!first || type === "server") {
			continue;
		}
		const help = cells[columns.description] ?? "";
		if (!help) {
			throw new Error(`${file}: ${first} (${section}) has no description`);
		}
		const admin = accessOf(type, cells[columns.flag] ?? "");
		const aliases =
			columns.aliases === null ? [] : namesIn(cells[columns.aliases] ?? "");
		const key = [section, admin, help].join("\u0000");
		const existing = byKey.get(key);
		if (existing) {
			existing.names.push(first, ...aliases);
		} else {
			byKey.set(key, {
				admin,
				help,
				names: [first, ...aliases],
				plugin: section,
				section: admin === null ? LIVE_PLAYER_CATEGORY : undefined,
			});
		}
	}
	return [...byKey.values()];
}

/**
 * The snapshot's commands that the titan plugins do not register (`known`
 * holds every name docs-gen read, lower case). A row is left out when any of
 * its names is known: the plugin source wins.
 */
export function liveOnlyCommands(known: ReadonlySet<string>): CommandSource[] {
	return LIVE_COMMAND_FILES.flatMap((file) =>
		parseLiveCommands(readFileSync(join(ROOT, file), "utf8"), file)
	).filter((c) => !c.names.some((n) => known.has(n.toLowerCase())));
}
