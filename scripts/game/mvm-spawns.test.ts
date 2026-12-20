// MvM spawn names (titantf/titan#959): every Where of a popfile in
// game/custom/mvm names a spawn its map has. A missing one floods the console
// with "Invalid Where argument" and keeps those robots home. The maps' spawn
// names are in game/custom/mvm/map-spawns.json, which
// game/tests/missions/map-spawns.py writes from the maps on a game server.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const MVM = join(GAME, "custom", "mvm");
const VOTE_SP = join(
	GAME,
	"tf/addons/sourcemod/scripting/titan-mvm/vote.sp",
);
const FOLDERS = ["population", "population-community"];
const WHERE =
	/^[ \t]*"?(?:Where|ClosestPoint)"?[ \t]+"?(?<name>[A-Za-z0-9_-]+)"?[ \t]*$/gimu;
const COMMENT = /\/\/[^\n]*/gu;
const POP = /\.pop$/u;
// Where TF2 places a robot relative to the defenders, not at a named spawn.
const RELATIVE = new Set(["ahead", "behind", "anywhere"]);
// A WaveSpawn with no robot, used as a timer or to fire outputs: it names no
// spawn on purpose, and TF2 warns once when the mission loads.
const NO_SPAWN = new Set(["none", "nowhere"]);

const spawns: Record<string, string[]> = JSON.parse(
	readFileSync(join(MVM, "map-spawns.json"), "utf8"),
);
const maps = Object.keys(spawns).sort((a, b) => b.length - a.length);

/** The map a popfile belongs to: the longest map name its name starts with. */
function mapOf(popfile: string): string | undefined {
	const name = popfile.toLowerCase().replace(POP, "");
	return maps.find((map) => name === map || name.startsWith(`${map}_`));
}

/** Whether a popfile uses a name outside Where too, so it makes the spawn. */
function madeHere(text: string, name: string): boolean {
	const word = new RegExp(
		`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`,
		"giu",
	);
	const uses = text.match(word)?.length ?? 0;
	const wheres = [...text.matchAll(WHERE)].filter(
		(m) => m.groups?.name?.toLowerCase() === name.toLowerCase(),
	).length;
	return uses > wheres;
}

/** The Where names of a popfile that its map lacks. */
function missing(folder: string, popfile: string, map: string): string[] {
	const text = readFileSync(join(MVM, folder, popfile), "utf8")
		.replaceAll("\r\n", "\n")
		.replace(COMMENT, "");
	const have = new Set(spawns[map]);
	const out = new Set<string>();
	for (const m of text.matchAll(WHERE)) {
		const name = m.groups?.name ?? "";
		const lower = name.toLowerCase();
		if (RELATIVE.has(lower) || NO_SPAWN.has(lower) || have.has(lower)) {
			continue;
		}
		if (!madeHere(text, name)) {
			out.add(name);
		}
	}
	return [...out];
}

/** Every popfile of a known map with a Where its map lacks. */
function badPopfiles(): { checked: number; bad: string[] } {
	const bad: string[] = [];
	let checked = 0;
	for (const folder of FOLDERS) {
		for (const popfile of readdirSync(join(MVM, folder)).sort()) {
			const map = POP.test(popfile) ? mapOf(popfile) : undefined;
			if (map === undefined) {
				continue;
			}
			checked++;
			const names = missing(folder, popfile, map).join(", ");
			if (names !== "") {
				bad.push(`${folder}/${popfile}: ${names} (${map})`);
			}
		}
	}
	return { checked, bad };
}

describe("MvM popfile spawn names (#959)", () => {
	test("the spawn list is sorted and in lower case", () => {
		expect(maps.length).toBeGreaterThan(100);
		for (const [map, names] of Object.entries(spawns)) {
			expect(map).toBe(map.toLowerCase());
			expect(names).toEqual([...names].sort());
			expect(names).toEqual(names.map((name) => name.toLowerCase()));
		}
	});

	test("every Where names a spawn of its map", () => {
		const { checked, bad } = badPopfiles();
		expect(checked).toBeGreaterThan(300);
		expect(bad).toEqual([]);
	});

	test("a Change Mission vote cannot load another map's popfile", () => {
		const vote = readFileSync(VOTE_SP, "utf8");
		expect(vote).toContain(
			'AddCommandListener(Vote_OnCallVote, "callvote");',
		);
		expect(vote).toContain(
			'Format(full, sizeof(full), "%s_%s", map, details);',
		);
		expect(vote).toContain("Vote_Start(client, entry);");
	});
});
