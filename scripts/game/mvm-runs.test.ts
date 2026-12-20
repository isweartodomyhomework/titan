// MvM Escort, Raid and Demolition runs (titantf/titan#1095, ported from
// Renown) and the Civilian run (titantf/titan#1096): the menu entries, the
// hooks in menu.sp, vote.sp and wave.sp, the convars, the XP reasons and the
// end of a run. Source pins; the pure rules (phases, hit cap, capture bar,
// XP cap, Engineer health and spots) are in tests/test-titan-mvm-runs.sp.
// `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const read = (rel: string) =>
	readFileSync(join(SCRIPTING, rel), "utf8").replaceAll("\r\n", "\n");
const main = read("titan-mvm.sp");
const pure = read("titan-mvm/run-pure.sp");
const run = read("titan-mvm/run.sp");
const runMenu = read("titan-mvm/run-menu.sp");
const civilian = read("titan-mvm/run-civilian.sp");
const raid = read("titan-mvm/run-raid.sp");
const engineers = read("titan-mvm/run-engineers.sp");
const route = read("titan-mvm/run-route.sp");
const menu = read("titan-mvm/menu.sp");
const vote = read("titan-mvm/vote.sp");
const wave = read("titan-mvm/wave.sp");
const sm = read("tests/test-titan-mvm-runs.sp");
const RUN_FILES = [
	"run-pure.sp",
	"run.sp",
	"run-menu.sp",
	"run-route.sp",
	"run-civilian.sp",
	"run-raid.sp",
	"run-engineers.sp",
];
const MAX_LINES = 500;
const EM_DASH = "\u2014";
// Name, default, min and max as written in run.sp (dots escaped).
const CONVARS = [
	["titan_mvm_escort", "1", "0\\.0", "1\\.0"],
	["titan_mvm_raid", "1", "0\\.0", "1\\.0"],
	["titan_mvm_demolition", "1", "0\\.0", "1\\.0"],
	["titan_mvm_civilian", "1", "0\\.0", "1\\.0"],
	["titan_mvm_run_seconds", "600", "120\\.0", "3600\\.0"],
	["titan_mvm_civilian_seconds", "480", "120\\.0", "3600\\.0"],
	["titan_mvm_run_end_seconds", "18", "5\\.0", "120\\.0"],
	["titan_mvm_run_win_xp", "500", "0\\.0", "5000\\.0"],
	["titan_mvm_run_step_xp", "150", "0\\.0", "2000\\.0"],
	["titan_mvm_run_xp_cap", "1000", "0\\.0", "10000\\.0"],
	["titan_mvm_run_hit_cap", "0\\.08", "0\\.0", "1\\.0"],
];
const RAW_MAX = /#define ROUTE_RAW_MAX (?<value>\d+)/u;
const REPLY_BYTES = /#define ROUTE_REPLY_BYTES (?<value>\d+)/u;
// ";-12345 -12345 -1234" is at most 21 bytes a nav point.
const POINT_BYTES = 21;

/** The body of the function whose head is `head`, up to its closing brace. */
function body(source: string, head: string) {
	const start = source.indexOf(head);
	expect(start).toBeGreaterThanOrEqual(0);
	return source.slice(start, source.indexOf("\n}\n", start));
}

describe("MvM runs (#1095)", () => {
	test("the run files are included in order after the scaling", () => {
		let last = main.indexOf('#include "titan-mvm/scale-wave.sp"');
		expect(last).toBeGreaterThan(0);
		for (const file of RUN_FILES) {
			const at = main.indexOf(`#include "titan-mvm/${file}"`);
			expect({ file, after: at > last }).toEqual({ file, after: true });
			last = at;
		}
	});

	test("the pure rules have no game state and are in the SourceMod test", () => {
		expect(sm).toContain('#include "../titan-mvm/run-pure.sp"');
		expect(pure).not.toContain("ConVar");
		expect(pure).not.toContain("GetEntProp");
		expect(pure).not.toContain("GetClient");
	});

	test("every titan-mvm file is under 500 lines, no em dash in the runs", () => {
		const dir = join(SCRIPTING, "titan-mvm");
		const sources = readdirSync(dir).filter((name) => name.endsWith(".sp"));
		for (const file of sources) {
			const lines = read(`titan-mvm/${file}`).split("\n").length;
			expect({ file, lines }).toEqual({
				file,
				lines: Math.min(lines, MAX_LINES),
			});
		}
		for (const file of RUN_FILES) {
			const dash = read(`titan-mvm/${file}`).includes(EM_DASH);
			expect({ file, dash }).toEqual({ file, dash: false });
		}
		expect(sm.includes(EM_DASH)).toBe(false);
	});

	test("the convars default in code", () => {
		for (const [name, value, min, max] of CONVARS) {
			const head = `CreateConVar\\("${name}", "${value}", "[^"]+"`;
			expect(run).toMatch(
				new RegExp(`${head}, _, true, ${min}, true, ${max}\\)`, "u")
			);
		}
		expect(run).toContain(
			'CreateConVar("titan_mvm_escort_model", "models/player/civilian/civilian.mdl", '
		);
	});

	test("Escort is not offered without the Civilian model (#865)", () => {
		const offered = body(runMenu, "static bool Run_Offered(int kind");
		expect(offered).toContain("!g_cvRunOn[kind].BoolValue");
		expect(offered).toContain("kind == RUN_ESCORT && !Civilian_HasModel()");
		expect(offered).toContain("Route_Plan() < RUN_ROUTE_MIN");
		// Left out of the menu, not greyed out (only Civilian says why).
		expect(body(runMenu, "void Run_MenuItems(Menu menu)")).toContain(
			"if (!Run_Offered(kind, why, sizeof(why)))\n\t\t{\n\t\t\tRun_MenuWhyNot(menu, kind, why);\n\t\t\tcontinue;"
		);
		expect(body(runMenu, "static void Run_MenuWhyNot(Menu menu")).toContain(
			"kind != RUN_CIVILIAN"
		);
		// Typed by hand, the run is refused with the reason.
		expect(body(runMenu, "bool Run_Available(int kind")).toContain(
			"if (!Run_Offered(kind, why, maxlen))"
		);
		expect(body(runMenu, "bool Run_CanPick(int client")).toContain(
			"Run_Available(kind, why, sizeof(why))"
		);
	});

	test("the model is checked once the convars are set, and sent to players", () => {
		expect(body(main, "public void OnConfigsExecuted()")).toContain(
			"Run_OnConfigsExecuted();"
		);
		const check = body(civilian, "void Civilian_CheckModel()");
		expect(check).toContain("FileExists(model, true)");
		expect(check).toContain("AddFileToDownloadsTable(file);");
		expect(body(civilian, "bool Civilian_Start()")).toContain(
			"!g_bCivilianModel"
		);
	});

	test("menu.sp, vote.sp and wave.sp hand runs to run.sp", () => {
		expect(body(menu, "void Menu_ShowTiers(int client)")).toContain(
			"Run_MenuItems(menu);"
		);
		expect(body(menu, "public int Menu_OnTier(")).toContain(
			"else if (info[0] == '@')"
		);
		const choose = body(menu, "static void Menu_Choose(int client");
		expect(choose).toContain("bool run = Run_Entry(mission, entry);");
		expect(choose).toContain("if (run && !Run_CanPick(client, mission))");
		expect(body(vote, "void Vote_Switch(int client")).toContain(
			"if (Run_Switch(client, entry))"
		);
		expect(body(wave, "public void Event_WaveStart(")).toContain(
			"!Mvm_IsSpecial() && !Run_Quiet()"
		);
	});

	test("titan-mvm.sp hands the map, client and movement hooks to the runs", () => {
		expect(body(main, "public void OnClientDisconnect(int client)")).toContain(
			"Run_OnDisconnect(client);"
		);
		expect(body(main, "public void OnMapEnd()")).toContain("Run_OnMapEnd();");
		expect(body(main, "public void OnPluginEnd()")).toContain(
			"Run_OnPluginEnd();"
		);
		expect(main).toContain(
			"return Civilian_RunCmd(client, buttons, vel, angles);"
		);
	});

	test("rewards go through titan-economy with its own reasons, capped a run", () => {
		expect(main).toContain(
			"#undef REQUIRE_PLUGIN\n#include <titan/chat>\n#include <titan/economy>\n"
		);
		const pay = body(run, "static void Run_Pay(int baseXp");
		expect(pay).toContain(
			'GetFeatureStatus(FeatureType_Native, "TitanEconomy_AwardXP")'
		);
		expect(pay).toContain(
			"Run_Reward(baseXp, g_iRunPaid[client], g_cvRunXpCap.IntValue)"
		);
		expect(pay).toContain("TitanEconomy_AwardXP(client, pay * 1000, reason);");
		expect(body(run, "void Run_Step(const char[] text)")).toContain(
			'Run_Pay(g_cvRunStepXp.IntValue, "waveCompleted");'
		);
		expect(body(run, "void Run_End(bool won")).toContain(
			'Run_Pay(g_cvRunWinXp.IntValue, "missionCompleted");'
		);
	});

	test("a finished run shows the result, holds readying up, then the next mission", () => {
		const end = body(run, "void Run_End(bool won");
		expect(end).toContain("Run_RoundWin(won ? TFTeam_Red : TFTeam_Blue);");
		expect(end).toContain("g_cvRunEndSeconds.FloatValue");
		expect(body(run, "static void Run_RoundWin(TFTeam team)")).toContain(
			'CreateEntityByName("game_round_win")'
		);
		expect(run).toContain(
			'AddCommandListener(Run_OnReady, "tournament_player_readystate");'
		);
		expect(body(run, "public Action Run_OnReady(")).toContain(
			"Run_HoldsReady(g_RunPhase, want, ready)"
		);
		expect(body(run, "public Action Timer_RunOver(")).toContain(
			"Run_Reset();\n\tMission_LoadRandom();"
		);
		// An Over run never goes live again (no restart).
		expect(body(pure, "stock RunPhase Run_Next(")).not.toContain(
			"case RunPhase_Over"
		);
	});

	test("a run is won at its goal and lost three ways", () => {
		expect(run).toContain('Run_End(false, "the Civilian is down");');
		expect(run).toContain('Run_End(false, "the clock ran out");');
		expect(run).toContain('Run_End(false, "the robots took the wave");');
		expect(civilian).toContain(
			'Run_End(true, "the Civilian reached the robots\' side");'
		);
		expect(raid).toContain('Run_End(true, "every point is captured");');
		expect(raid).toContain('Run_End(true, "every robot sentry is destroyed");');
	});

	test("one hit takes at most the hit cap from the Civilian and the sentries", () => {
		expect(body(civilian, "public Action Civilian_OnTakeDamage(")).toContain(
			"Run_CapHit(damage, g_iCivilianHealth, g_cvRunHitCap.FloatValue)"
		);
		expect(body(raid, "public Action Raid_OnTakeDamage(")).toContain(
			"Run_CapHit(damage, g_iRaidMaxHealth, g_cvRunHitCap.FloatValue)"
		);
		expect(body(pure, "stock float Run_CapHit(")).toContain(
			"float(maxHealth) * share"
		);
	});

	test("TF2's endless waves are on only around a run and put back after", () => {
		expect(body(run, "static void Run_Reset()")).toContain(
			"Run_SetEndless(false);"
		);
		expect(body(run, "bool Run_Switch(int client")).toContain(
			"Run_SetEndless(true);"
		);
		expect(run).toContain('"tf_mvm_endless_force_on"');
	});

	test("the route comes from TF2's own nav mesh and fits the reply buffer", () => {
		expect(route).toContain("NavMesh.GetNavAreasFromBuildPath");
		expect(route).toContain("n < most");
		const raw = Number(RAW_MAX.exec(route)?.groups?.value);
		const bytes = Number(REPLY_BYTES.exec(route)?.groups?.value);
		expect(raw * POINT_BYTES + 3).toBeLessThan(bytes);
	});
});

describe("MvM Civilian run (#1096)", () => {
	test("the Engineers stand at checked nav mesh spots away from the robots", () => {
		expect(main).toContain("#include <titan/spots>\n");
		const find = body(engineers, "static int Engineers_Find(");
		expect(find).toContain(
			"TitanSpots_NavCandidates(batch, TITAN_SPOTS_NAV_BATCH)"
		);
		expect(find).toContain("TitanSpots_Check(batch[i], opt, batch, 0, spot)");
		expect(find).toContain("opt.objectiveClear = ENGINEERS_OBJECTIVE_CLEAR;");
		expect(body(engineers, "static int Engineers_Pick(")).toContain(
			"Run_EngineerSpotFits("
		);
		// Living robots count by distance and by sight when the wave starts.
		const robots = body(engineers, "static float Engineers_FromRobots(");
		expect(robots).toContain("Route_RobotDistance(spot)");
		expect(robots).toContain("GetClientEyePosition(client, eye);");
		expect(robots).toContain("seen = !TR_DidHit();");
		expect(body(engineers, "bool Engineers_Start()")).toContain(
			"Engineers_Find(spots, true)"
		);
	});

	test("a map without room does not offer the run and says why", () => {
		expect(body(runMenu, "static bool Run_Offered(int kind")).toContain(
			"return Engineers_Room(why, maxlen);"
		);
		const room = body(engineers, "bool Engineers_Room(char[] why");
		expect(room).toContain(
			"no room for 3 Engineers away from the robots on this map"
		);
		expect(room).toContain("no nav mesh on this map");
	});

	test("3 Engineers, start Uber, hit cap and health from the defenders and x1000", () => {
		expect(pure).toContain("#define RUN_ENGINEERS 3");
		const start = body(engineers, "bool Engineers_Start()");
		expect(start).toContain(
			"Run_EngineerHealth(Scale_Defenders(), Scale_X1000Damage())"
		);
		const spawn = body(engineers, "static bool Engineers_Spawn(");
		expect(spawn).toContain("TF2_SetPlayerClass(bot, TFClass_Engineer");
		expect(spawn).toContain(
			"TF2_AddCondition(bot, TFCond_UberchargedCanteen, RUN_START_UBER);"
		);
		expect(spawn).toContain(
			"SDKHook_OnTakeDamageAlive, Engineers_OnTakeDamage"
		);
		expect(body(engineers, "public Action Engineers_OnTakeDamage(")).toContain(
			"Run_CapHit(damage, g_iEngineersHealth, g_cvRunHitCap.FloatValue)"
		);
	});

	test("health and place of every Engineer show for everyone", () => {
		expect(body(engineers, "static void Engineers_Mark(bool all)")).toContain(
			"Route_Annotate(slot, pos, bot, text, 9999.0);"
		);
		expect(body(run, "static void Run_ShowHud(float left)")).toContain(
			"case RUN_CIVILIAN: Engineers_State(state, sizeof(state));"
		);
	});

	test("lost the moment one Engineer dies, won when the clock runs out", () => {
		expect(body(run, "public void Event_RunDeath(")).toContain(
			"Engineers_OnDeath(victim);"
		);
		expect(body(engineers, "static void Engineers_Down(int slot)")).toContain(
			"Run_End(false, why);"
		);
		expect(engineers).toContain('Run_End(true, "every Engineer made it");');
		const tick = body(run, "public Action Timer_RunTick(");
		expect(tick).toContain("left <= 0.0 && !Run_WinsOnClock(g_iRunKind)");
		expect(tick).toContain(
			"case RUN_CIVILIAN: Engineers_Tick(g_fRunSeconds - left, g_fRunSeconds);"
		);
		expect(body(run, "static void Run_StopObjective()")).toContain(
			"Engineers_Stop();"
		);
		expect(body(run, "void Run_OnDisconnect(int client)")).toContain(
			"Engineers_OnDisconnect(client);"
		);
	});

	test("step XP each quarter of the clock, through the same capped pay", () => {
		expect(body(engineers, "void Engineers_Tick(")).toContain(
			"Run_Step(text);"
		);
		expect(body(run, "public void Event_RunWaveStart(")).toContain(
			"case RUN_CIVILIAN: started = Engineers_Start();"
		);
	});
});
