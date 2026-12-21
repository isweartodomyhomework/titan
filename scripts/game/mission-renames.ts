/**
 * Mission names (titantf/titan#1151): every popfile is
 * mvm_<map>_<difficulty>_<mission>, the difficulty one of nor, int, adv, exp
 * right after the map's name. game/custom/mvm/mission-renames.txt lists the
 * old names; `bun run game:missions` writes them for the site, which reads an
 * old name in a stored setting (a switched-off mission, a stats row) as the new
 * one.
 */
import { mapOfPopfile } from "./gen-missions";

export const RENAMES_PATH = "game/custom/mvm/mission-renames.txt";
export const RENAMES_JSON_PATH =
	"apps/server/src/services/servers/map-pools/mission-renames.json";

const NEWLINE = /\r?\n/u;
/** What follows the map's name: a difficulty, then the mission in lower case. */
const MISSION_PART = /^_(?:nor|int|adv|exp)_[a-z0-9][a-z0-9_-]*$/u;
const MAP_LINE = /^\/\/ map: (mvm_[a-z0-9_]+)\s*$/u;

export interface Rename {
	from: string;
	to: string;
}

/** Whether a popfile name (no ".pop") follows the template on one of `maps`. */
export function onTemplate(maps: readonly string[], name: string): boolean {
	const map = mapOfPopfile(maps, name);
	return (
		map !== null &&
		name === name.toLowerCase() &&
		MISSION_PART.test(name.slice(map.length))
	);
}

/** mission-renames.txt: `old<TAB>new<TAB>// source` per line; `//` lines are comments. */
export function readRenames(text: string): Rename[] {
	return text
		.split(NEWLINE)
		.filter((line) => line.trim() !== "" && !line.startsWith("//"))
		.map((line) => {
			const [from = "", to = ""] = line.split("\t");
			return { from: from.trim(), to: to.trim() };
		});
}

/**
 * `// map: <name>` lines in mission-renames.txt: maps off the rotation that
 * server-only old names are for. With the rotation, the maps a rename is on.
 */
export function readRenameMaps(text: string): string[] {
	return text.split(NEWLINE).flatMap((line) => {
		const map = MAP_LINE.exec(line)?.[1];
		return map ? [map] : [];
	});
}

/** One line per map (of the new name): `old>new; old>new`, as missions.json. */
export function renderRenames(
	maps: readonly string[],
	renames: readonly Rename[]
): string {
	const table = new Map<string, string[]>();
	for (const { from, to } of renames) {
		const map = (mapOfPopfile(maps, to) ?? "").toLowerCase();
		table.set(map, [...(table.get(map) ?? []), `${from}>${to}`]);
	}
	const out: Record<string, string> = {};
	for (const map of [...table.keys()].toSorted()) {
		out[map] = (table.get(map) ?? []).join("; ");
	}
	return `${JSON.stringify(out, null, 2)}\n`;
}
