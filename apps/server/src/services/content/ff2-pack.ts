// The Freak Fortress content pack (titantf/titan#629): the files FF2 Rewrite
// makes clients download on the Hub's vsh_ and ff2_ maps. FF2 Rewrite only
// sends what each boss config lists in its download sections, plus the arena
// dome and one sound of its own, so the pack follows the same rules
// (freak_fortress_2/core/bosses.sp, dome.sp and events.sp of 1.3.319). Pure
// helpers for scripts/build-content-manifest.ts: no file access.

export const FF2_PACK = {
	description:
		"Models, materials and sounds for every Freak Fortress boss on Titan's servers, and the arena dome.",
	key: "mode-ff2",
	name: "Freak Fortress",
} as const;

/** Sent by FF2 Rewrite itself on every map it runs (dome.sp, events.sp). */
export const FF2_CORE_FILES = [
	"materials/models/kirillian/brsphere/br_fog.vmt",
	"materials/models/kirillian/brsphere/br_fog.vtf",
	"models/kirillian/brsphere_huge.dx90.vtx",
	"models/kirillian/brsphere_huge.mdl",
	"models/kirillian/brsphere_huge.vvd",
	"sound/saxton_hale/9000.wav",
] as const;

/** One key of a KeyValues file: a value, or a section of further keys. */
export interface KvEntry {
	key: string;
	value: string | KvEntry[];
}

const TOKEN_RE = /"([^"]*)"|(\/\/[^\n]*)|([{}])|([^\s"{}]+)/gu;

/**
 * Parses SourceMod KeyValues text as FF2 Rewrite's ConfigMap reads it:
 * quoted or bare keys and values, `{ }` sections, `//` comments.
 */
export function parseKeyValues(text: string): KvEntry[] {
	const root: KvEntry[] = [];
	const stack: KvEntry[][] = [root];
	let pending: string | null = null;
	for (const match of text.matchAll(TOKEN_RE)) {
		if (match[2] !== undefined) {
			continue;
		}
		const current = stack.at(-1) ?? root;
		if (match[3] === "{") {
			const section: KvEntry[] = [];
			current.push({ key: pending ?? "", value: section });
			stack.push(section);
			pending = null;
		} else if (match[3] === "}") {
			if (stack.length > 1) {
				stack.pop();
			}
			pending = null;
		} else if (pending === null) {
			pending = match[1] ?? match[4] ?? "";
		} else {
			current.push({ key: pending, value: match[1] ?? match[4] ?? "" });
			pending = null;
		}
	}
	return root;
}

const sectionsOf = (entries: readonly KvEntry[], key: string) =>
	entries.flatMap((entry) =>
		entry.key === key && typeof entry.value !== "string" ? [entry.value] : []
	);

/** The boss config names in a characters.cfg, in list order, once each. */
export function ff2BossList(charactersCfg: string): string[] {
	const bosses = new Set<string>();
	for (const pack of parseKeyValues(charactersCfg)) {
		if (typeof pack.value === "string") {
			continue;
		}
		for (const list of sectionsOf(pack.value, "bosses")) {
			for (const boss of list) {
				bosses.add(boss.key);
			}
		}
	}
	return [...bosses];
}

/** A file a boss sends; `optional` ones (a model's .phy) are skipped when absent. */
export interface Ff2File {
	optional: boolean;
	path: string;
}

const MODEL_EXTS = ["mdl", "dx90.vtx", "vvd", "phy"] as const;
const MATERIAL_EXTS = ["vtf", "vmt"] as const;
const SLASHES_RE = /[\\/]+/gu;
const EXTRA_ARG_RE = /^(?:time|vo|slot)|name|artist/u;
const PATHLIKE_RE = /[/\\.]/u;

const clean = (raw: string) => raw.trim().replace(SLASHES_RE, "/");
const model = (base: string): Ff2File[] =>
	MODEL_EXTS.map((ext) => ({
		optional: ext === "phy",
		path: `${clean(base)}.${ext}`,
	}));
const material = (base: string): Ff2File[] =>
	MATERIAL_EXTS.map((ext) => ({
		optional: false,
		path: `${clean(base)}.${ext}`,
	}));
const file = (path: string): Ff2File[] => [
	{ optional: false, path: clean(path) },
];

/** bosses.sp IsNotExtraArg: music names, times and slots are not files. */
const isFileKey = (key: string) =>
	key !== "" && !(EXTRA_ARG_RE.test(key) && !PATHLIKE_RE.test(key));

/**
 * Whether an entry is `"models/x" "mdl"` (the key, typed by its value) rather
 * than `"1" "sound/x.mp3"` (the value). bosses.sp tells them apart by length:
 * `KeyBufferSize(key) + extra > strlen(value) + 1`, where `extra` is 1 for
 * download and filenet sections, 10 for mod_download and 5 for mat_download.
 */
const typedForm = (key: string, value: string, extra: number) =>
	key.length + extra > value.length;

function downloadEntry(key: string, value: string | KvEntry[]): Ff2File[] {
	if (typeof value !== "string") {
		return file(key);
	}
	if (!typedForm(key, value, 1)) {
		return file(value);
	}
	if (value[1] === "a") {
		return material(key);
	}
	return value[1] === "d" || value[1] === "o" ? model(key) : file(key);
}

/** The files one entry of a boss config section sends, by the section's name. */
function sectionEntry(
	section: string,
	key: string,
	value: string | KvEntry[]
): Ff2File[] {
	if (!isFileKey(key)) {
		return [];
	}
	if (section === "download" || section.startsWith("filenet")) {
		return downloadEntry(key, value);
	}
	const plain = (extra: number) =>
		typeof value === "string" && !typedForm(key, value, extra) ? value : key;
	if (section === "mod_download") {
		return model(plain(10));
	}
	return section === "mat_download" ? material(plain(5)) : [];
}

/** The files one boss config makes clients download, in config order. */
export function ff2BossFiles(cfg: string): Ff2File[] {
	const files: Ff2File[] = [];
	for (const character of parseKeyValues(cfg)) {
		if (typeof character.value === "string") {
			continue;
		}
		for (const section of character.value) {
			if (typeof section.value === "string") {
				continue;
			}
			for (const { key, value } of section.value) {
				files.push(...sectionEntry(section.key, key, value));
			}
		}
	}
	return files;
}

export interface Ff2PackFiles {
	/** Every file, once (case-insensitive), sorted; optional only if no boss needs it. */
	files: Ff2File[];
	/** Bosses in the list without a config. */
	missingConfigs: string[];
}

/**
 * Every file FF2 Rewrite sends for a boss list: its own files and each listed
 * boss's downloads. `readConfig` returns a boss's config text, or null.
 */
export function ff2PackFiles(
	charactersCfg: string,
	readConfig: (boss: string) => string | null
): Ff2PackFiles {
	const byPath = new Map<string, Ff2File>();
	const add = (entry: Ff2File) => {
		const key = entry.path.toLowerCase();
		const seen = byPath.get(key);
		if (!seen || (seen.optional && !entry.optional)) {
			byPath.set(key, entry);
		}
	};
	for (const path of FF2_CORE_FILES) {
		add({ optional: false, path });
	}
	const missingConfigs: string[] = [];
	for (const boss of ff2BossList(charactersCfg)) {
		const cfg = readConfig(boss);
		if (cfg === null) {
			missingConfigs.push(boss);
			continue;
		}
		for (const entry of ff2BossFiles(cfg)) {
			add(entry);
		}
	}
	const files = [...byPath.values()].sort((a, b) =>
		a.path < b.path ? -1 : Number(a.path > b.path)
	);
	return { files, missingConfigs };
}
