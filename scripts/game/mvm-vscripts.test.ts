// MvM map script guards (titantf/titan#905): a map config runs a titan_*.nut that
// setup-mvm-vscripts.sh installs into tf/scripts/vscripts. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");
const lines = (rel: string) =>
	read(rel)
		.split("\n")
		.map((line) => line.split("//")[0].trim())
		.filter(Boolean);
const SCRIPT_EXECUTE = /^script_execute (?<name>\S+)$/u;
const TITAN_NUT = /^titan_[a-z0-9_]+\.nut$/u;

describe("MvM map script guards (#905)", () => {
	test("setup.sh sources the installer on the MvM server only", () => {
		expect(read("server/setup.sh")).toContain(
			'[[ $TITAN_GAMEMODES == mvm ]] && { mc=$G/custom/mvm/map-cfg; tf2_install "$G"/custom/mvm/cfg/*.cfg "$TF/cfg/sourcemod/"; . "$G/server/setup-mvm-vscripts.sh"; }'
		);
		const install = read("server/setup-mvm-vscripts.sh");
		expect(install).toContain('"$G"/custom/mvm/vscripts/titan_*.nut');
		expect(install).toContain('tf2_install "$f" "$TF/scripts/vscripts/"');
	});

	test("every script a map config runs is a titan_ file in the repo", () => {
		const shipped = readdirSync(join(GAME, "custom/mvm/vscripts"));
		for (const name of shipped) {
			expect(name).toMatch(TITAN_NUT);
		}
		const run = readdirSync(join(GAME, "custom/mvm/map-cfg"))
			.filter((name) => name.endsWith(".cfg"))
			.flatMap((name) => lines(`custom/mvm/map-cfg/${name}`))
			.map((line) => line.match(SCRIPT_EXECUTE)?.groups?.name)
			.filter((name): name is string => Boolean(name));
		expect(run).toEqual(["titan_tsl_counter_guard"]);
		for (const name of run) {
			expect(shipped).toContain(`${name}.nut`);
		}
	});

	test("koth_trainsawlaser runs the kill counter guard", () => {
		expect(lines("custom/mvm/map-cfg/koth_trainsawlaser.cfg")).toEqual([
			"script_execute titan_tsl_counter_guard",
		]);
		const guard = read("custom/mvm/vscripts/titan_tsl_counter_guard.nut");
		// Wraps the game's own registration once per map and keeps calling it.
		expect(guard).toContain('if (!("TitanTslGuard" in getroottable()))');
		expect(guard).toContain("collect = ::__CollectGameEventCallbacks");
		expect(guard).toContain("::TitanTslGuard.collect(scope)");
		// Only the map's counter: both handlers, compiled from tsl_counter.nut.
		expect(guard).toContain('src.find("tsl_counter") != null');
		expect(guard).toContain(
			'"OnGameEvent_scorestats_accumulated_update" in scope'
		);
	});
});
