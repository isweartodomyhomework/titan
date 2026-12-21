/**
 * The files Mann vs. Machine missions need on the player's side (titantf/titan#805):
 * wave bar icons (`ClassIcon`), warning sounds and models that the popfiles of
 * game/custom/mvm name, through the templates they use and the files they `#base`.
 *
 * game/custom/mvm/mission-assets.txt says where each of those files comes from;
 * `bun run game:test` (scripts/game/mvm-assets.test.ts) fails when a mission names a
 * file that list does not have, so a new mission cannot ship with blank icons.
 * scripts/game/mvm-assets-gen.ts writes the list.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
	mapOfPopfile,
	PULLED_PATH,
	readMaps,
	readPulled,
} from "./gen-missions";

const ROOT = join(import.meta.dir, "..", "..");
export const ASSETS_PATH = "game/custom/mvm/mission-assets.txt";
export const ADDITIONS_PATH = "game/custom/mvm/mode-mvm-additions.txt";
/** In the order the game finds a popfile (gen-missions.ts). */
export const POPFILE_FOLDERS = [
	"game/custom/mvm/potato-memes/scripts/population",
	"game/custom/mvm/population",
	"game/custom/mvm/population-community",
];

/** Where a file a mission needs comes from (mission-assets.txt). */
export const SHIPS_IN = [
	// TF2 itself.
	"stock",
	// The published launcher packs (Titan Desktop) and their FastDL copies.
	"core",
	"mode-mvm",
	// potato-memes/content.txt: FastDL, on the maps that use it.
	"potato-memes",
	// Packed inside the bsp of every map whose missions name it.
	"map",
	// mode-mvm-additions.txt: on FastDL (content-20261221-mvm-icons), in the pack from its next build.
	"fastdl",
] as const;
export type ShipsIn = (typeof SHIPS_IN)[number];
/** A file nobody ships, with why: `missing: <why>`. */
const MISSING = "missing:";

const NEWLINE = /\r?\n/u;
/** A quoted string, a brace or a bare word; `//` comments are cut first. */
const TOKEN = /"[^"\n]*"?|[{}]|[^\s{}"]+/gu;
const BASE_LINE = /^\s*#base\s+"?(?<base>[^"\s]+)/iu;
const WARNING_SOUND =
	/^(firstspawnwarningsound|lastspawnwarningsound|donewarningsound|startwavewarningsound|sound)$/u;
const SOUND_FILE = /\.(wav|mp3|ogg)$/iu;
const MODEL_FILE = /\.mdl$/iu;
/** Sound characters (`)`, `#`, `^`, …) and a `<volume>|` prefix before the path. */
const SOUND_PREFIX = /^(?:[^|/]*\|)?[)(#^*@<>!?$}]*/u;
const SLASHES = /[\\/]+/gu;
const LEADING_SLASH = /^\//u;

export interface PopNode {
	children?: PopNode[];
	key: string;
	value?: string;
}

const unquote = (token: string) =>
	token.startsWith('"') ? token.replaceAll('"', "") : token;

function stripComments(text: string): string {
	return text
		.split(NEWLINE)
		.map((line) => {
			// A `//` inside quotes (a URL, a sound path) is not a comment.
			let quoted = false;
			for (let i = 0; i < line.length - 1; i += 1) {
				if (line[i] === '"') {
					quoted = !quoted;
				} else if (!quoted && line[i] === "/" && line[i + 1] === "/") {
					return line.slice(0, i);
				}
			}
			return line;
		})
		.join("\n");
}

/** The `#base` files of a popfile, lower case, in order. */
export function popfileBases(text: string): string[] {
	const bases: string[] = [];
	for (const line of text.split(NEWLINE)) {
		const base = BASE_LINE.exec(line)?.groups?.base;
		if (base) {
			bases.push(base.toLowerCase());
		}
	}
	return bases;
}

/** A popfile as a tree of keys, in file order (repeated keys kept). */
export function parsePopfile(text: string): PopNode[] {
	const tokens = (
		stripComments(text)
			.split(NEWLINE)
			.filter((line) => !BASE_LINE.test(line))
			.join("\n")
			.match(TOKEN) ?? []
	).filter((token) => !(token.startsWith("[$") || token.startsWith("[!$")));
	let at = 0;
	const block = (): PopNode[] => {
		const nodes: PopNode[] = [];
		while (at < tokens.length) {
			const token = tokens[at] as string;
			at += 1;
			if (token === "}") {
				return nodes;
			}
			if (token === "{") {
				nodes.push({ children: block(), key: "" });
				continue;
			}
			const next = tokens[at];
			if (next === "{") {
				at += 1;
				nodes.push({ children: block(), key: unquote(token) });
			} else if (next === undefined || next === "}") {
				nodes.push({ key: unquote(token) });
			} else {
				at += 1;
				nodes.push({ key: unquote(token), value: unquote(next) });
			}
		}
		return nodes;
	};
	return block();
}

/** The file a `ClassIcon`, sound or model value names, below tf/, lower case. */
export function iconPath(icon: string): string {
	return `materials/hud/leaderboard_class_${icon.toLowerCase()}.vmt`;
}

export function soundPath(value: string): string | null {
	const path = value.trim().replace(SOUND_PREFIX, "");
	if (!SOUND_FILE.test(path)) {
		return null;
	}
	const clean = path.replace(SLASHES, "/").replace(LEADING_SLASH, "");
	return `sound/${clean}`.toLowerCase();
}

export function modelPath(value: string): string | null {
	const path = value.trim().replace(SLASHES, "/").replace(LEADING_SLASH, "");
	if (!MODEL_FILE.test(path)) {
		return null;
	}
	const lower = path.toLowerCase();
	return lower.startsWith("models/") ? lower : `models/${lower}`;
}

interface PopfileRefs {
	/** Files named outside the Templates blocks. */
	assets: Set<string>;
	/** Each template's own files and the templates it uses. */
	templates: Map<string, { assets: Set<string>; uses: Set<string> }>;
	/** Templates named outside the Templates blocks. */
	uses: Set<string>;
}

function collect(
	nodes: readonly PopNode[],
	into: { assets: Set<string>; uses: Set<string> },
	templates?: PopfileRefs["templates"]
): void {
	for (const node of nodes) {
		const key = node.key.toLowerCase();
		if (node.children) {
			if (key === "templates" && templates) {
				for (const template of node.children) {
					const own = { assets: new Set<string>(), uses: new Set<string>() };
					collect(template.children ?? [], own);
					templates.set(template.key.toLowerCase(), own);
				}
			} else {
				collect(node.children, into, templates);
			}
			continue;
		}
		const value = node.value ?? "";
		if (!value) {
			continue;
		}
		if (key === "classicon") {
			into.assets.add(iconPath(value));
		} else if (key === "template") {
			into.uses.add(value.toLowerCase());
		} else if (WARNING_SOUND.test(key)) {
			const sound = soundPath(value);
			if (sound) {
				into.assets.add(sound);
			}
		} else {
			const model = modelPath(value);
			if (model) {
				into.assets.add(model);
			}
		}
	}
}

export function popfileRefs(text: string): PopfileRefs {
	const refs: PopfileRefs = {
		assets: new Set(),
		templates: new Map(),
		uses: new Set(),
	};
	collect(parsePopfile(text), refs, refs.templates);
	return refs;
}

/** Reads popfiles by lower-case name, the first folder that has one winning. */
export type PopfileReader = (name: string) => string | null;

export function folderReader(root = ROOT): PopfileReader {
	const files = new Map<string, string>();
	for (const folder of POPFILE_FOLDERS) {
		for (const file of readdirSync(join(root, folder))) {
			const key = file.toLowerCase();
			if (key.endsWith(".pop") && !files.has(key)) {
				files.set(key, join(root, folder, file));
			}
		}
	}
	return (name) => {
		const path = files.get(name.toLowerCase());
		return path && existsSync(path) ? readFileSync(path, "utf8") : null;
	};
}

/**
 * The files one mission needs: its own, those of the templates it uses
 * (from itself or the files it `#base`s, nearest first) and theirs. A base
 * that no folder holds is TF2's own (robot_standard.pop, robot_giant.pop).
 */
export function missionAssets(name: string, read: PopfileReader): Set<string> {
	const text = read(name);
	if (text === null) {
		throw new Error(`No popfile ${name}`);
	}
	const own = popfileRefs(text);
	const templates = new Map(own.templates);
	const seen = new Set([name.toLowerCase()]);
	const queue = popfileBases(text);
	while (queue.length > 0) {
		const base = queue.shift() as string;
		if (seen.has(base)) {
			continue;
		}
		seen.add(base);
		const baseText = read(base);
		if (baseText === null) {
			continue;
		}
		for (const [key, template] of popfileRefs(baseText).templates) {
			if (!templates.has(key)) {
				templates.set(key, template);
			}
		}
		queue.push(...popfileBases(baseText));
	}
	const assets = new Set(own.assets);
	const used = new Set<string>();
	const uses = [...own.uses];
	while (uses.length > 0) {
		const key = uses.pop() as string;
		const template = templates.get(key);
		if (used.has(key) || !template) {
			continue;
		}
		used.add(key);
		for (const asset of template.assets) {
			assets.add(asset);
		}
		uses.push(...template.uses);
	}
	return assets;
}

/** The missions titan-mvm plays: `mvm_*.pop` of a rotation map, not pulled. */
export function playedMissions(root = ROOT): string[] {
	const maps = readMaps(root);
	const pulled = readPulled(readFileSync(join(root, PULLED_PATH), "utf8"));
	const names = new Set<string>();
	for (const folder of POPFILE_FOLDERS) {
		for (const file of readdirSync(join(root, folder))) {
			const name = file.toLowerCase();
			const mission = name.slice(0, -".pop".length);
			if (
				name.startsWith("mvm_") &&
				name.endsWith(".pop") &&
				!pulled.has(mission) &&
				mapOfPopfile(maps, mission)
			) {
				names.add(name);
			}
		}
	}
	return [...names].sort();
}

/** Every file the played missions need, with the missions that need it. */
export function allMissionAssets(root = ROOT): Map<string, Set<string>> {
	const read = folderReader(root);
	const out = new Map<string, Set<string>>();
	for (const mission of playedMissions(root)) {
		for (const asset of missionAssets(mission, read)) {
			const missions = out.get(asset) ?? new Set<string>();
			missions.add(mission.slice(0, -".pop".length));
			out.set(asset, missions);
		}
	}
	return out;
}

export interface AssetRow {
	path: string;
	/** A SHIPS_IN value, or `missing: <why>`. */
	where: string;
}

export const isMissing = (where: string) => where.startsWith(MISSING);
export const isShipsIn = (where: string): where is ShipsIn =>
	(SHIPS_IN as readonly string[]).includes(where);

/** mission-assets.txt: `<path>\t<where>`, `#` comments. */
export function readAssetRows(text: string): AssetRow[] {
	return text
		.split(NEWLINE)
		.filter((line) => line.trim() !== "" && !line.startsWith("#"))
		.map((line) => {
			const [path = "", where = ""] = line.split("\t");
			return { path, where };
		});
}

export interface Addition {
	bytes: number;
	path: string;
	sha: string;
	/** owner/repo@commit, and the file's path there. */
	source: string;
	sourcePath: string;
}

/** mode-mvm-additions.txt: `<blob sha-1>\t<bytes>\t<source>\t<source path>\t<path>`. */
export function readAdditions(text: string): Addition[] {
	return text
		.split(NEWLINE)
		.filter((line) => line.trim() !== "" && !line.startsWith("#"))
		.map((line) => {
			const [sha = "", bytes = "", source = "", sourcePath = "", path = ""] =
				line.split("\t");
			return { bytes: Number(bytes), path, sha, source, sourcePath };
		});
}
