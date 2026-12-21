// Old Hub map-cfg loader (game/server/plugins/titan-mapconfigs.sp), replayed
// over the configs in game/custom/hub/map-cfg: on each map unload_gamemodes.cfg
// runs, then every <prefix>.cfg whose name starts the map, in path order. The
// server keeps loaded plugins and cvar values across map changes, so these
// tests carry both from map to map and check that nothing one mode sets leaks
// into the next (issue #40: x1000 left on under Freak Fortress and Dodgeball).
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const MAP_CFG = join(ROOT, "game", "custom", "hub", "map-cfg");
const MAP_CYCLE = join(ROOT, "game", "custom", "hub", "umc_mapcycle.txt");
const EXEC_PREFIX = "sourcemod/map-cfg/";
const TOKEN_RE = /"(?<quoted>[^"]*)"|(?<bare>\S+)/gu;
const CYCLE_RE =
	/^\s*"(?<map>[^"]+)"\s*\{\s*(?:"display"\s*"(?<display>[^"]+)"\s*)?\}/u;
const LINE_RE = /\r?\n/u;
// Plugin cvars: only the plugin reads them, and the mode that loads the plugin
// sets them. hostname: every mode config sets it and titan-server formats it.
const NOT_ENGINE = [
	"cv_bumpercar_",
	"hale_",
	"mgemod_",
	"mtf2_",
	"pb_",
	"portalgun_",
	"sb_",
	"sbox_",
	"sf2_",
	"sm_",
	"tf2x10", // tf2x10_, tf2x100_, tf2x1000_
];
const isEngineCvar = (name: string) =>
	name !== "hostname" && !NOT_ENGINE.some((p) => name.startsWith(p));

const X1000 = "ctf_2fort";
const FF2 = "vsh_manncohq_v14";
const DODGEBALL = "tfdb_box_night_a3";
const X1000_PLUGIN = "disabled/tf2x1000";
const FF2_PLUGIN = "disabled/freakfortress/freak_fortress_2";
const DB_PLUGIN = "disabled/dodgeball/tf2_dodgeball";
const SF2_PLUGIN = "disabled/slender/sf2";

interface Server {
	cvars: Map<string, string>;
	plugins: Set<string>;
}

const texts = new Map<string, string[]>();
function lines(rel: string): string[] {
	let cached = texts.get(rel);
	if (!cached) {
		cached = readFileSync(join(MAP_CFG, rel), "utf8").split(LINE_RE);
		texts.set(rel, cached);
	}
	return cached;
}

function tokens(line: string): string[] {
	const out: string[] = [];
	for (const m of line.matchAll(TOKEN_RE)) {
		const { quoted, bare } = m.groups ?? {};
		const word = quoted ?? bare ?? "";
		if (bare?.startsWith("//")) {
			break;
		}
		out.push(word);
	}
	return out;
}

/** Runs one config file the way the engine does, with SourceMod's commands. */
function exec(server: Server, rel: string, depth = 0): void {
	if (depth > 8) {
		throw new Error(`exec loop at ${rel}`);
	}
	for (const line of lines(rel)) {
		const t = tokens(line.trim());
		const [cmd, a, b, c] = t;
		if (!cmd || cmd.startsWith("#")) {
			continue;
		}
		if (cmd === "exec") {
			// server.cfg and other files outside the tree set none of these cvars
			if (a?.startsWith(EXEC_PREFIX)) {
				exec(server, a.slice(EXEC_PREFIX.length), depth + 1);
			}
		} else if (cmd === "sm" && a === "plugins" && c) {
			if (b === "load") {
				server.plugins.add(c);
			} else if (b === "unload") {
				server.plugins.delete(c);
			}
		} else if (cmd === "sm_cvar" && a !== undefined && b !== undefined) {
			server.cvars.set(a, b);
		} else if (a !== undefined) {
			server.cvars.set(cmd, a);
		}
	}
}

function walk(dir: string): string[] {
	const out: string[] = [];
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) {
			out.push(...walk(full));
		} else if (name.toLowerCase().endsWith(".cfg")) {
			out.push(relative(MAP_CFG, full).replaceAll("\\", "/"));
		}
	}
	return out;
}
const ALL = walk(MAP_CFG);

const RESET = `exec ${EXEC_PREFIX}unload_gamemodes.cfg`;
const fileName = (rel: string) => rel.slice(rel.lastIndexOf("/") + 1, -4);
const folder = (rel: string) => rel.slice(0, rel.lastIndexOf("/"));

/** A config whose first command unloads every mode. */
function resetsModes(rel: string): boolean {
	const first = readFileSync(join(MAP_CFG, rel), "utf8")
		.split(LINE_RE)
		.map((line) => line.trim())
		.find((line) => line && !line.startsWith("//"));
	return first?.toLowerCase() === RESET;
}

/**
 * The configs titan-mapconfigs runs for a map, in its order. A match is left
 * out when a longer one from another folder resets the modes first (#708).
 */
function configsFor(map: string): string[] {
	const lower = map.toLowerCase();
	const found = ALL.filter((rel) => {
		const name = fileName(rel);
		return !name.includes("load_") && lower.startsWith(name.toLowerCase());
	}).sort((x, y) => (x < y ? -1 : Number(x > y)));
	return found.filter(
		(rel) =>
			!found.some(
				(other) =>
					fileName(other).length > fileName(rel).length &&
					folder(other).toLowerCase() !== folder(rel).toLowerCase() &&
					resetsModes(other)
			)
	);
}

function changeLevel(server: Server, map: string): Server {
	exec(server, "unload_gamemodes.cfg");
	for (const rel of configsFor(map)) {
		exec(server, rel);
	}
	return server;
}

function play(...maps: string[]): Server {
	const server: Server = { cvars: new Map(), plugins: new Set() };
	for (const map of maps) {
		changeLevel(server, map);
	}
	return server;
}

function engineCvars(server: Server): Record<string, string> {
	return Object.fromEntries(
		[...server.cvars].filter(([name]) => isEngineCvar(name)).sort()
	);
}

function cycleMaps(): string[] {
	const maps = new Set<string>();
	for (const line of readFileSync(MAP_CYCLE, "utf8").split(LINE_RE)) {
		const m = CYCLE_RE.exec(line);
		if (m?.groups?.map) {
			maps.add(m.groups.display ?? m.groups.map);
		}
	}
	return [...maps];
}

describe("hub map-cfg: x1000, Freak Fortress and Dodgeball (issue #40)", () => {
	test("each mode is found from its map prefix", () => {
		expect(configsFor(X1000)).toContain("x1000/ctf_2fort.cfg");
		expect(configsFor(FF2)).toEqual(["freakfortress/vsh_.cfg"]);
		expect(configsFor("ff2_example_map")).toEqual(["freakfortress/ff2_.cfg"]);
		expect(configsFor(DODGEBALL)).toEqual(["dodgeball/tfdb_.cfg"]);
	});

	test("vsh_dr_ maps run Deathrun only, never Freak Fortress first (#708)", () => {
		expect(configsFor("vsh_dr_bank_v13")).toEqual(["deathrun/vsh_dr_.cfg"]);
		const s = play("vsh_dr_bank_v13");
		expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
		expect(s.plugins.has("disabled/deathrun/deathrun")).toBe(true);
	});

	test("x1000 -> Freak Fortress: x1000 off, its cvars back, FF2 on", () => {
		const s = play(X1000, FF2);
		expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
		expect(s.plugins.has(FF2_PLUGIN)).toBe(true);
		expect(s.plugins.has(DB_PLUGIN)).toBe(false);
		expect(s.cvars.get("sv_airaccelerate")).toBe("10");
		expect(s.cvars.get("tf_grapplinghook_enable")).toBe("0");
		expect(s.cvars.get("tf_bot_quota")).toBe("2");
		expect(s.cvars.get("mp_timelimit")).toBe("60");
		expect(s.cvars.get("tf_arena_round_time")).toBe("450");
	});

	test("Freak Fortress -> Dodgeball: FF2 off, its round time and team names back", () => {
		const s = play(X1000, FF2, DODGEBALL);
		expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
		expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
		expect(s.plugins.has(DB_PLUGIN)).toBe(true);
		expect(s.cvars.get("tf_arena_round_time")).toBe("0");
		expect(s.cvars.get("mp_tournament_blueteamname")).toBe("BLU");
		expect(s.cvars.get("sv_airaccelerate")).toBe("10");
	});

	test("Dodgeball -> x1000: x1000 back on with its own cvars", () => {
		const s = play(X1000, FF2, DODGEBALL, X1000);
		expect(s.plugins.has(X1000_PLUGIN)).toBe(true);
		expect(s.plugins.has(FF2_PLUGIN)).toBe(false);
		expect(s.plugins.has(DB_PLUGIN)).toBe(false);
		expect(s.cvars.get("sv_airaccelerate")).toBe("150");
		expect(s.cvars.get("tf_grapplinghook_enable")).toBe("1");
		expect(s.cvars.get("tf_bot_quota")).toBe("10");
	});

	test("Slender Fortress (#43): every voted slender_ map loads SF2 with a boss pack that exists, the next mode unloads it", () => {
		const packs = readFileSync(
			join(ROOT, "game/tf/addons/sourcemod/configs/sf2/profiles_packs.cfg"),
			"utf8"
		);
		const slender = cycleMaps().filter((map) => map.startsWith("slender_"));
		expect(slender.length).toBeGreaterThan(20);
		for (const map of slender) {
			const s = play(X1000, map);
			expect(s.plugins.has(SF2_PLUGIN)).toBe(true);
			expect(s.plugins.has(X1000_PLUGIN)).toBe(false);
			const pack = s.cvars.get("sf2_boss_profile_pack");
			if (pack) {
				expect(packs).toContain(`"${pack}"`);
			}
			expect(play(map, X1000).plugins.has(SF2_PLUGIN)).toBe(false);
		}
		expect(
			play("slender_newfnaf3_b2_demonhamster").cvars.get(
				"sf2_boss_profile_pack"
			)
		).toBe("fnaf");
	});

	test("x1000 / x10 mode cvars are on only with their plugin (they outlive it)", () => {
		expect(play(DODGEBALL, X1000).cvars.get("tf2x1000_enabled")).toBe("1");
		const ff2 = play(X1000, FF2);
		expect(ff2.cvars.get("tf2x1000_enabled")).toBe("0");
		expect(ff2.cvars.get("tf2x10_enabled")).toBe("1");
		const db = play(X1000, FF2, DODGEBALL);
		expect(db.cvars.get("tf2x1000_enabled")).toBe("0");
		expect(db.cvars.get("tf2x10_enabled")).toBe("0");
		const vsh = play(FF2, "vsh_distillery");
		expect(vsh.plugins.has("disabled/tf2x10")).toBe(false);
		expect(vsh.cvars.get("tf2x10_enabled")).toBe("0");
	});

	test("every engine cvar a map config sets is reset by unload_gamemodes.cfg", () => {
		const reset = play().cvars;
		exec({ cvars: reset, plugins: new Set() }, "unload_gamemodes.cfg");
		const missing = new Set<string>();
		for (const rel of ALL) {
			const s: Server = { cvars: new Map(), plugins: new Set() };
			exec(s, rel);
			for (const name of s.cvars.keys()) {
				if (isEngineCvar(name) && !reset.has(name)) {
					missing.add(`${name} (${rel})`);
				}
			}
		}
		expect([...missing].sort()).toEqual([]);
	});

	test("after any mode, x1000, Freak Fortress and Dodgeball maps start as on a fresh server", () => {
		const before = new Map<string, string>();
		for (const map of cycleMaps()) {
			before.set(configsFor(map).join(" "), map);
		}
		const leaks: string[] = [];
		for (const target of [X1000, FF2, DODGEBALL]) {
			const fresh = play(target);
			for (const prev of before.values()) {
				const s = play(prev, target);
				if (
					JSON.stringify(engineCvars(s)) !== JSON.stringify(engineCvars(fresh))
				) {
					leaks.push(`cvars: ${prev} -> ${target}`);
				}
				const extra = [...s.plugins].filter((p) => !fresh.plugins.has(p));
				if (extra.length) {
					leaks.push(`plugins: ${prev} -> ${target}: ${extra.join(", ")}`);
				}
			}
		}
		expect(leaks).toEqual([]);
	});
});

describe("hub map-cfg: VScript modes keep the old mode plugins off", () => {
	const GUNGAME = "disabled/gungame/tfgungame";
	const HUNTED = "disabled/hunted/hunted";
	const ROYALE = "disabled/royale/royale";

	test("Gun Game: VScript gg_ maps run without the plugin, the plugin maps keep it", () => {
		const vscript = play("gg_badworks_v18");
		expect(vscript.plugins.has(GUNGAME)).toBe(false);
		expect(vscript.cvars.get("sm_servertype")).toBe("Gun Game");
		const plugin = play("gg_badworks_v18", "gg_2fort_a3");
		expect(plugin.plugins.has(GUNGAME)).toBe(true);
		expect(play("gg_2fort_a3", "gg_hydro_v18").plugins.has(GUNGAME)).toBe(
			false
		);
	});

	test("Mobster VIP: vip_ maps run without The Hunted's plugin, The Hunted keeps it", () => {
		const mobster = play("vip_vineyard_rc1l");
		expect(mobster.plugins.has(HUNTED)).toBe(false);
		expect(mobster.cvars.get("sm_servertype")).toBe("Mobster VIP");
		for (const map of ["vip_hunted_043", "vip_tfc_hunted"]) {
			const hunted = play(map);
			expect(hunted.plugins.has(HUNTED)).toBe(true);
			expect(hunted.cvars.get("sm_servertype")).toBe("The Hunted");
		}
		expect(play("vip_hunted_043", "vip_idol_b13l").plugins.has(HUNTED)).toBe(
			false
		);
	});

	test("Battle Royale BigCity runs without the Fortress Royale plugin", () => {
		const br = play("br_bigcity_royale_v5");
		expect(br.plugins.has(ROYALE)).toBe(false);
		expect(br.cvars.get("sm_servertype")).toBe("Battle Royale");
	});

	test("Crypto Forest has none of the trade map extras", () => {
		const crypto = play("crypto_forest_a2");
		expect(configsFor("crypto_forest_a2")).toEqual(["chill/crypto_.cfg"]);
		expect([...crypto.plugins].filter((p) => p !== "disabled/qswf")).toEqual(
			[]
		);
		expect(crypto.cvars.get("sm_servertype")).toBe("Hangout");
	});
});

describe("hub map-cfg: Sandbox loads its build menu (issue #970)", () => {
	const AIO = "disabled/sandbox/TF2Sandbox-AIO";
	const NO_UPDATER = "disabled/sandbox-noupdater";
	const at = (rel: string, cmd: string) =>
		lines(rel).findIndex((line) => tokens(line.trim()).join(" ") === cmd);

	test("the Updater stand-in loads before TF2Sandbox-AIO and unloads after it", () => {
		const load = "sandbox/gm_.cfg";
		const stub = at(load, `sm plugins load ${NO_UPDATER}`);
		expect(stub).toBeGreaterThanOrEqual(0);
		expect(stub).toBeLessThan(at(load, `sm plugins load ${AIO}`));
		const unload = "unload_gamemodes.cfg";
		const aio = at(unload, `sm plugins unload ${AIO}`);
		expect(aio).toBeGreaterThanOrEqual(0);
		expect(at(unload, `sm plugins unload ${NO_UPDATER}`)).toBeGreaterThan(aio);
	});

	test("Sandbox maps load both; the next map has neither", () => {
		for (const map of [
			"gm_worldwide_tf2_v2",
			"gm_tropics_v3b",
			"pk_bigcity_tf",
		]) {
			const s = play(map);
			expect(s.plugins.has(NO_UPDATER)).toBe(true);
			expect(s.plugins.has(AIO)).toBe(true);
			const next = play(map, X1000);
			expect(next.plugins.has(NO_UPDATER)).toBe(false);
			expect(next.plugins.has(AIO)).toBe(false);
		}
	});
});

describe("hub map-cfg: mode plugins load after what they need (issue #593)", () => {
	const NOOP = "disabled/steamtools-noop";
	const GUN = "disabled/portalmod_gun";
	const at = (rel: string, cmd: string) =>
		lines(rel).findIndex((line) => tokens(line.trim()).join(" ") === cmd);
	const before = (rel: string, first: string, then: string) => {
		const a = at(rel, first);
		expect(a).toBeGreaterThanOrEqual(0);
		expect(a).toBeLessThan(at(rel, then));
	};

	test("the SteamTools stand-in loads before the portal gun, unloads after", () => {
		before(
			"chill/trade_.cfg",
			`sm plugins load ${NOOP}`,
			`sm plugins load ${GUN}`
		);
		before(
			"unload_gamemodes.cfg",
			`sm plugins unload ${GUN}`,
			`sm plugins unload ${NOOP}`
		);
		const map = "ach_villains_city_day_v3";
		const s = play(map);
		expect(s.plugins.has(NOOP)).toBe(true);
		expect(s.plugins.has(GUN)).toBe(true);
		expect(play(map, X1000).plugins.has(NOOP)).toBe(false);
	});

	test("jse_tracker loads before the jump plugins that need it", () => {
		for (const p of ["jse_scoreboard", "jse_teleport"]) {
			before(
				"jump/jump_.cfg",
				"sm plugins load disabled/jump/jse_tracker",
				`sm plugins load disabled/jump/${p}`
			);
		}
	});

	test("Gun Game loads tf_econ_data first", () => {
		before(
			"gungame/tfgungame.cfg",
			"sm plugins load disabled/tf_econ_data",
			"sm plugins load disabled/gungame/tfgungame"
		);
	});
});
