// Potato's Memes vs Machines missions (titantf/titan#962): the GPL-3.0 pack
// folder setup-potato-memes.sh installs as tf/custom/potato-memes. Source pins.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { readPulled } from "./gen-missions";

const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");
const FOLDER = "custom/mvm/potato-memes";
const POPS = `${FOLDER}/scripts/population`;
const BASE_LINE = /^\s*#base\s+"?(?<base>[^"\s]+)/gimu;
const STOCK_BASES = [
	"robot_standard.pop",
	"robot_giant.pop",
	"robot_gatebot.pop",
];
const SOURCE =
	"https://github.com/potato-tf/MemesAssets/tree/2ae979c3a537f72d52f7e1a712604991dc79f3fb";

const files = readdirSync(join(GAME, POPS));
const missions = files.filter((name) => name.startsWith("mvm_"));
const rotation = read("server/rotations/mvm.txt")
	.split("\n")
	.map((line) => line.split("//")[0].trim())
	.filter(Boolean);

describe("Memes vs Machines missions (#962)", () => {
	test("setup.sh sources the installer, which fills tf/custom/potato-memes", () => {
		expect(read("server/setup.sh")).toContain(
			'. "$G/server/setup-potato-memes.sh"'
		);
		const install = read("server/setup-potato-memes.sh");
		expect(install).toContain("potato_dst=$TF/custom/potato-memes");
		expect(install).toContain(
			'tf2_install "$potato_src"/scripts/population/*.pop "$potato_dst/scripts/population/"'
		);
		expect(install).toContain(
			'tf2_install "$potato_src/LICENSE" "$potato_src/README.md" "$potato_dst/"'
		);
	});

	test("the pack's GPL-3.0 licence and a source link go with the files", () => {
		expect(read(`${FOLDER}/LICENSE`)).toContain(
			"GNU GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007"
		);
		expect(read(`${FOLDER}/README.md`)).toContain(SOURCE);
	});

	test("every mission is credited, in play and on a map of the rotation", () => {
		const readme = read(`${FOLDER}/README.md`);
		const pulled = readPulled(read("custom/mvm/missions-pulled.txt"));
		expect(missions.length).toBeGreaterThan(0);
		for (const name of missions) {
			const pop = name.slice(0, -".pop".length);
			expect(pulled.has(pop.toLowerCase())).toBe(false);
			const map = rotation.find((m) => pop.startsWith(`${m}_`));
			expect(map).toBeDefined();
			expect(readme).toContain(`\`${map}\``);
		}
	});

	test("popfiles #base only stock templates or the pack's renamed ones", () => {
		for (const name of files) {
			expect(name).not.toBe("robot_giant.pop");
			for (const match of read(`${POPS}/${name}`).matchAll(BASE_LINE)) {
				const base = match.groups?.base ?? "";
				expect(
					STOCK_BASES.includes(base) ||
						(base.endsWith("_potato.pop") && files.includes(base))
				).toBe(true);
			}
			expect(read(`${POPS}/${name}`).toLowerCase()).not.toContain(
				"customupgradesfile"
			);
		}
	});
});
