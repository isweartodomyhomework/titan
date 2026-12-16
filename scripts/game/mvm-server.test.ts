// MvM server (titantf/titan#546): the ready rotation, the Machine Attacks
// popfiles setup.sh installs, and the defender count from server.env to
// TF2's own MvM limits. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SUBTITLE = /^"[^"/]+"\s+"(?<text>[^"]+)"$/u;
const BASE_LINE = /^#base\s+(?<base>\S+)/gmu;
const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");

const STOCK_MVM = [
	"mvm_decoy",
	"mvm_coaltown",
	"mvm_mannworks",
	"mvm_bigrock",
	"mvm_mannhattan",
	"mvm_rottenburg",
	"mvm_ghost_town",
];
// hamn's New Version remakes, not redmyclan's originals (titantf/titan#643).
const NEW_VERSION = /^mvm_ma_ep\d+(?:b\d?)?_3_v\d+a?$/u;
const STAC_INTERP_OFF = /^stac_max_interp_ms "0"$/mu;
const CHANNEL_LIMIT = /^net_chan_limit_msec "1000"$/mu;
const COMMAND_LIMIT = /^sv_maxusrcmdprocessticks "24"$/mu;
const AOT_MAP = /^(cp|ctf|koth|pl)_[a-z0-9_]+$/;
const rotation = read("server/rotations/mvm.txt")
	.split("\n")
	.map((line) => line.split("//")[0].trim())
	.filter(Boolean);
const popfiles = readdirSync(join(GAME, "custom/mvm/population"))
	.filter((name) => name.endsWith(".pop"))
	.map((name) => name.slice(0, -".pop".length));
const machineAttacks = rotation.filter((map) => map.startsWith("mvm_ma_"));

describe("MvM rotation (game/server/rotations/mvm.txt)", () => {
	test("the stock MvM maps, then hamn's 21 Machine Attacks maps, each once", () => {
		expect(rotation.slice(0, STOCK_MVM.length)).toEqual(STOCK_MVM);
		expect(machineAttacks).toHaveLength(21);
		for (const map of machineAttacks) {
			expect(map).toMatch(NEW_VERSION);
		}
		expect(new Set(rotation).size).toBe(rotation.length);
	});

	test("the other maps are Attack on Teufort maps of a mode it plays (#612)", () => {
		const aot = rotation.filter((map) => !map.startsWith("mvm_"));
		expect(aot.length).toBeGreaterThan(0);
		for (const map of aot) {
			expect(map).toMatch(AOT_MAP);
		}
	});

	test("Attack on Teufort maps come up all through the rotation, never two in a row (#612)", () => {
		const places = rotation.flatMap((map, i) =>
			map.startsWith("mvm_") ? [] : [i]
		);
		expect(places[0]).toBe(STOCK_MVM.length);
		for (const [i, place] of places.slice(1).entries()) {
			expect(place - places[i]).toBeGreaterThan(1);
			expect(place - places[i]).toBeLessThan(40);
		}
		expect(rotation.length - (places.at(-1) ?? 0)).toBeLessThan(40);
	});

	test("every Machine Attacks map has its popfile, every popfile a map", () => {
		for (const map of machineAttacks) {
			expect(popfiles).toContain(map);
		}
		expect(popfiles.toSorted()).toEqual(machineAttacks.toSorted());
	});

	test("the popfiles need only stock bases (no custom upgrades file)", () => {
		for (const pop of popfiles) {
			const text = read(`custom/mvm/population/${pop}.pop`);
			for (const match of text.matchAll(BASE_LINE)) {
				expect(["robot_standard.pop", "robot_giant.pop"]).toContain(
					match.groups?.base
				);
			}
			expect(text.toLowerCase()).not.toContain("customupgradesfile");
		}
	});
});

// titantf/titan#59: the old titan MvM servers' community maps.
describe("community MvM maps", () => {
	const folder = "custom/mvm/population-community";
	const files = readdirSync(join(GAME, folder));
	const missions = files.filter((name) => name.startsWith("mvm_"));
	const community = rotation.filter(
		(map) =>
			map.startsWith("mvm_") &&
			!map.startsWith("mvm_ma_") &&
			!STOCK_MVM.includes(map)
	);

	test("every community map has a mission, every mission a map", () => {
		expect(community.length).toBeGreaterThan(150);
		for (const map of community) {
			expect(missions.some((name) => name.includes(map))).toBe(true);
		}
		for (const name of missions) {
			expect(community.some((map) => name.includes(map))).toBe(true);
		}
	});

	test("setup.sh installs them", () => {
		expect(read("server/setup.sh")).toContain(
			'tf2_install "$G"/custom/mvm/population-community/*.pop "$TF/scripts/population/"'
		);
	});
});

describe("setup.sh and titan-mvm", () => {
	const setup = read("server/setup.sh");

	test("server.env TITAN_MVM_DEFENDERS (6 to 10) sets TF2's MvM limits", () => {
		expect(setup).toContain("\nTITAN_MVM_DEFENDERS=6\n");
		expect(setup).toContain("[[ $TITAN_MVM_DEFENDERS =~ ^([6-9]|10)$ ]]");
		expect(setup).toContain('tf2_write "$TF/cfg/titan-mvm.cfg" 644 <<CFG\n');
		expect(setup).toContain(
			"\nsm_cvar tf_mvm_defenders_team_size $TITAN_MVM_DEFENDERS\n"
		);
		expect(setup).toContain("\nsm_cvar tf_mvm_max_connected_players 10\n");
		expect(setup).toContain("\nexec titan-mvm.cfg ");
	});

	test("setup.sh installs the popfiles where titan-mvm reads them", () => {
		expect(setup).toContain(
			'tf2_install "$G"/custom/mvm/population/*.pop "$TF/scripts/population/"'
		);
		expect(
			read("tf/addons/sourcemod/scripting/titan-mvm/mission.sp")
		).toContain('#define POPULATION_PATH "scripts/population/"');
	});

	test("setup.sh installs the upgrade stations and soundscapes hamn's maps need (#643)", () => {
		expect(setup).toContain(
			'tf2_install "$G"/custom/mvm/scripts/ma_pu/*.txt "$TF/scripts/ma_pu/"'
		);
		expect(setup).toContain(
			'tf2_install "$G"/custom/mvm/scripts/soundscapes_*.txt "$TF/scripts/"'
		);
		expect(readdirSync(join(GAME, "custom/mvm/scripts/ma_pu"))).toHaveLength(
			13
		);
	});

	test("repaired upgrades come last, so players with an older copy buy what they click (#643)", () => {
		const last = (file: string) =>
			[
				...read(`custom/mvm/scripts/ma_pu/${file}.txt`).matchAll(
					/"attribute"\s+"([^"]+)"/g
				),
			].at(-1)?.[1];
		expect(last("mvm_pu_engineer")).toBe(
			"damage bonus bullet vs sentry target"
		);
		expect(last("mvm_pu_demoman")).toBe("fuse bonus");
		expect(setup).toContain("-path '*/scripts/ma_pu' -exec mv -T");
		expect(setup).toContain("WARNING: tf/custom still has a scripts/ma_pu");
	});
});

// titantf/titan#590: Machine Attacks maps without x1000, and the old cash regen.
describe("TITAN_GAMEMODES=mvm (game/custom/mvm)", () => {
	const setup = read("server/setup.sh");
	const mapCfg = readdirSync(join(GAME, "custom/mvm/map-cfg")).filter((name) =>
		name.endsWith(".cfg")
	);
	// mvm_.cfg only names the mode of the stock MvM maps (#612), the other is
	// hamn's config of one map (#643).
	const NOT_A_MODE = new Set(["mvm_.cfg", "mvm_ma_ep13_3_v3.cfg"]);
	const prefixes = mapCfg
		.filter((name) => !(name.includes("load_") || NOT_A_MODE.has(name)))
		.map((name) => name.slice(0, -".cfg".length));
	const lines = (rel: string) =>
		read(rel)
			.split("\n")
			.map((line) => line.split("//")[0].trim())
			.filter(Boolean);

	test("every map loads x1000 first, Machine Attacks maps then unload it", () => {
		expect(lines("custom/mvm/map-cfg/unload_gamemodes.cfg")).toEqual([
			"sm plugins load tf2x1000",
			"tf2x1000_enabled 1",
			'sm_servertype "Attack on Teufort"',
			"sm plugins unload disabled/blockweapons_ma",
			"sig_perf_sendprop_optimize 0",
		]);
		for (const prefix of prefixes) {
			expect(lines(`custom/mvm/map-cfg/${prefix}.cfg`)).toEqual([
				"tf2x1000_enabled 0",
				"sm plugins unload tf2x1000",
				'sm_servertype "Machine Attacks"',
				"sm plugins load disabled/blockweapons_ma",
			]);
		}
		expect(lines("custom/mvm/map-cfg/mvm_.cfg")).toEqual([
			'sm_servertype "MvM"',
		]);
	});

	test("each Machine Attacks map matches a config, no stock map does", () => {
		const matches = (map: string) =>
			prefixes.some((prefix) => map.startsWith(prefix));
		for (const map of machineAttacks) {
			expect(matches(map)).toBe(true);
		}
		for (const map of STOCK_MVM) {
			expect(matches(map)).toBe(false);
		}
	});

	test("comcycle.cfg gives every human 500 cash", () => {
		expect(lines("custom/mvm/cfg/comcycle.cfg")).toEqual([
			"sm_addcash @humans 500",
		]);
	});

	test("setup.sh builds the loader and installs the mvm configs", () => {
		expect(setup).toContain("$TITAN_GAMEMODES == mvm ]] ||");
		expect(setup).toContain(
			"[[ $TITAN_GAMEMODES != 0 ]] && own+=(titan-mapconfigs)"
		);
		expect(setup).toContain(
			'mc=$G/custom/mvm/map-cfg; tf2_install "$G"/custom/mvm/cfg/*.cfg "$TF/cfg/sourcemod/"'
		);
	});

	test("setup.sh installs the settings of the old vote plugins (#593)", () => {
		const addons = read("server/setup-addons.sh");
		expect(addons).toContain(
			'tf2_install "$G/custom/mvm/configs/customvotes.cfg" "$SM/configs/"'
		);
		expect(addons).toContain(
			'tf2_install "$G/tf/cfg/sourcemod/gamevoting.cfg" "$TF/cfg/sourcemod/"'
		);
		expect(read("custom/mvm/configs/customvotes.cfg")).toContain(
			'"votemoneyregen"'
		);
	});

	// titantf/titan#603: the old MvM votes and the NativeVotes they need.
	test("setup.sh builds the MvM votes and loads the pinned nativevotes", () => {
		expect(setup).toContain(
			"[[ $TITAN_GAMEMODES == mvm ]] && own+=(mvm_restart_wave mvm_jumptowave mvm_speedmode)"
		);
		expect(setup).toContain('-i"$G/server/plugins/include"');
		expect(setup).toContain(
			'[[ $TITAN_GAMEMODES == mvm && $hub != *" nativevotes "* ]] && hub+="nativevotes "'
		);
		expect(setup).toContain(
			'select(.path == "nativevotes.smx") | .sha256\' "$G/vendor/plugins.json"'
		);
		expect(setup).toContain('[[ $want == *" $p.smx "* ]] && {');
		const vendored = JSON.parse(read("vendor/plugins.json")).plugins.find(
			(plugin: { path: string }) => plugin.path === "nativevotes.smx"
		);
		expect(vendored?.enabled).toBe(true);
		expect(vendored?.libraries).toContain("nativevotes");
	});

	test("!rtd stays on with TITAN_GAMEMODES=mvm (no map config loads it there)", () => {
		expect(read("server/setup-addons.sh")).toContain(
			'if [[ $TITAN_GAMEMODES != 1 ]]; then tf2_install "$BUILD/rtd/plugins/rtd.smx" "$SM/plugins/"'
		);
	});

	test("the MvM votes register the old commands", () => {
		const commands = {
			mvm_jumptowave: ["sm_wave"],
			mvm_restart_wave: ["sm_voterestart"],
			mvm_speedmode: [
				"sm_ready",
				"sm_votespeed",
				"sm_voteskip",
				"sm_voteready",
			],
		};
		for (const [plugin, names] of Object.entries(commands)) {
			const source = read(`server/plugins/${plugin}.sp`);
			expect(source).toContain("#include <nativevotes>");
			for (const name of names) {
				expect(source).toContain(`RegConsoleCmd("${name}",`);
			}
		}
	});

	// titantf/titan#593: headshots and the Machine Attacks subtitles of the old MvM servers.
	test("setup.sh builds the MvM headshots and subtitles", () => {
		expect(setup).toContain(
			"[[ $TITAN_GAMEMODES == mvm ]] && own+=(mvm_headshots translationhook)"
		);
		expect(setup).toContain(
			'"$G"/custom/mvm/maps_translation/*.cfg "$SM/configs/maps_translation/"'
		);
	});

	test("every Machine Attacks map has readable subtitles that fit the plugin", () => {
		const files = readdirSync(join(GAME, "custom/mvm/maps_translation"));
		expect(files.sort()).toEqual(
			machineAttacks.map((map) => `${map}.cfg`).sort()
		);
		for (const file of files) {
			const [root, open, ...rest] = lines(
				`custom/mvm/maps_translation/${file}`
			);
			expect([root, open, rest.pop()]).toEqual(['"translation"', "{", "}"]);
			expect(rest.length).toBeGreaterThan(1);
			for (const line of rest) {
				const text = SUBTITLE.exec(line)?.groups?.text;
				expect(text, `${file}: ${line}`).toBeDefined();
				expect(Buffer.byteLength(text ?? "")).toBeLessThan(256);
			}
		}
	});

	test("StAC's max interp kick is off with 0: 6.4.0 turns -1 into a 0 ms limit that kicks everyone", () => {
		expect(read("server/cfg/stac.cfg")).toMatch(STAC_INTERP_OFF);
	});

	test("StAC's start-up network limits are put back, so a slow first spawn does not drop the player", () => {
		const stac = read("server/cfg/stac.cfg");
		expect(stac).toMatch(CHANNEL_LIMIT);
		expect(stac).toMatch(COMMAND_LIMIT);
	});

	test("titan-chat tells players about /wave and /voterestart when a wave is lost", () => {
		expect(
			read("tf/addons/sourcemod/scripting/titan-chat/report.sp")
		).toContain(
			'HookEvent("mvm_wave_failed", Event_ReportAnnounce, EventHookMode_PostNoCopy);'
		);
	});

	test("tf2x1000 leaves MvM cash pickups alone while it is off", () => {
		const x1000 = read("server/plugins/tf2x1000.sp");
		const hook = x1000.slice(
			x1000.indexOf("public Action OnPickupMVMCurrency")
		);
		expect(hook.slice(0, hook.indexOf("GetEventInt"))).toContain(
			"if(!cvarEnabled.BoolValue)"
		);
	});

	test("tf2x10 only reads an uber charge from a medigun, so every class gets its x10 clips", () => {
		const x10 = read("server/plugins/tf2x10.sp");
		const hook = x10.slice(x10.indexOf("Action OnPostInventoryApplication"));
		expect(hook.slice(0, hook.indexOf("GetEntPropFloat"))).toContain(
			'HasEntProp(medigun, Prop_Send, "m_flChargeLevel")'
		);
	});
});
