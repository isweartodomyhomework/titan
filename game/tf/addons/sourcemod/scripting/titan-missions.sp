// titan-missions — Team Contracts (docs/game/ARCHITECTURE.md §10.1
// "titan-missions", §13 "quests-law").
//
// Every 40 minutes (40 % chance, at least 6 humans) a team mission starts:
// one objective ("single": first team to reach the points wins) or 2–3
// objectives ("scoring": each completion adds the objective's score, first
// team to the goal wins). Goals scale with the humans on RED/BLU and only go
// up during the run (MISSION_SCALE, scale.sp). Objectives come from the mission pool
// (GET /api/game/v1/missions/pool, cached), progress from the law engine.
// Contributions are `mission:<missionKey>:<team>` counters (audit); the win
// is the server-scoped `missions.complete` event and the SERVER pays the
// winners (3 500 base XP + a random item) and announces them.
//
// Replaces titan/mission/{function,stock,variable}.sp, the mission branch of
// titan/law/function.sp, the Team Contract part of titan/panel.sp and
// sm_startmission (titan/admin/command.sp).
//
// Modules (titan-missions/*.sp): globals, pool (mission pool fetch), run
// (timers, start, draw, completion, expiry), scale (goals from the humans,
// raises), progress (Titan_OnLaw), hud (start panel, centre text, side-panel
// lines), notices (rewards, results).
//
// Side quests (#865, #670; titan-missions/sidequest-*.sp, docs/game/SIDEQUESTS.md):
// short team quests ported from Renown (escort the Civilian, protect the
// Engineers, defend a spot, destroy, capture and hold, reach extraction, hold
// the line, crit window, MvM no upgrades round, and the MvM giant hunt, money
// magnet and Sentry Buster, #1086 to #1088), one at a time, at random
// (titan_sidequests_random) or by the root-only sm_sidequest. Modules:
// sidequest-rules (pure, tested), -state (settings), -zones (spots, ring),
// -npc (fake clients), -escort (nav path walk), -extract (trip spot), -line
// (the line, crossings), -hud, -bossbar (objective health on TF2's boss bar),
// -crits, -noupgrades, -mvm (robots, waves), -mvm-credits (credit packs), -api
// (events), -kinds (feasibility, setup), -kinds-tick (ticks, markers, kills),
// -director (draws, MvM reactions, command), -lifecycle (start, end, round
// hooks).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <ripext>
#include <titan/api>
#include <titan/version>
#include <titan/common/number>
#include <titan/common/chat>
#include <titan/common/entity>
#include <sdkhooks>
#include <titan/events/quests-law>
#include <titan/lawextra>
#include <titan/modes>
#include <titan/spots>

#undef REQUIRE_PLUGIN
#include <titan/hud>

#include "titan-quests-law/shared.sp"
#include "titan-missions/globals.sp"
#include "titan-missions/pool.sp"
#include "titan-missions/hud.sp"
#include "titan-missions/run.sp"
#include "titan-missions/scale.sp"
#include "titan-missions/progress.sp"
#include "titan-missions/notices.sp"
#include "titan-missions/sidequest-rules.sp"
#include "titan-missions/sidequest-defuse-rules.sp"
#include "titan-missions/sidequest-tank-rules.sp"
#include "titan-missions/sidequest-sniper-rules.sp"
#include "titan-missions/sidequest-supply-rules.sp"
#include "titan-missions/sidequest-laststand-rules.sp"
#include "titan-missions/sidequest-state.sp"
#include "titan-missions/sidequest-zones.sp"
#include "titan-missions/sidequest-npc.sp"
#include "titan-missions/sidequest-escort.sp"
#include "titan-missions/sidequest-extract.sp"
#include "titan-missions/sidequest-line.sp"
#include "titan-missions/sidequest-hud.sp"
#include "titan-missions/sidequest-bossbar.sp"
#include "titan-missions/sidequest-crits.sp"
#include "titan-missions/sidequest-noupgrades.sp"
#include "titan-missions/sidequest-mvm.sp"
#include "titan-missions/sidequest-mvm-credits.sp"
#include "titan-missions/sidequest-defuse.sp"
#include "titan-missions/sidequest-tank.sp"
#include "titan-missions/sidequest-sniper.sp"
#include "titan-missions/sidequest-supply.sp"
#include "titan-missions/sidequest-laststand.sp"
#include "titan-missions/sidequest-api.sp"
#include "titan-missions/sidequest-kinds.sp"
#include "titan-missions/sidequest-kinds-tick.sp"
#include "titan-missions/sidequest-director.sp"
#include "titan-missions/sidequest-lifecycle.sp"

public Plugin myinfo =
{
	name = "Titan Missions",
	author = "Titan",
	description = "Team Contracts: periodic team objectives from the law engine (server-rewarded)",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Globals_Init();
	Run_Init();
	Hud_Init();
	SideQuest_Init();
	g_bHud = LibraryExists("titan-hud");
	for (int client = 1; client <= MaxClients; client++)
	{
		Settings_Reset(client);
		if (QL_IsHuman(client) && TitanAPI_IsPlayerLoaded(client))
		{
			Settings_Load(client);
		}
	}
	if (TitanAPI_GetState() != TitanApi_Starting)
	{
		Pool_Fetch();
	}
}

public void OnPluginEnd()
{
	SideQuest_OnPluginEnd();
}

public void OnLibraryAdded(const char[] name)
{
	if (StrEqual(name, "titan-hud"))
	{
		g_bHud = true;
	}
}

public void OnLibraryRemoved(const char[] name)
{
	if (StrEqual(name, "titan-hud"))
	{
		g_bHud = false;
	}
}

public void OnMapStart()
{
	Run_OnMapStart();
	Hud_OnMapStart();
	SideQuest_OnMapStart();
}

/** The pool is drawn for this map's gamemode, known only once the configs ran. */
public void OnConfigsExecuted()
{
	Globals_OnConfigsExecuted();
	SideQuest_OnConfigsExecuted();
	if (TitanAPI_GetState() != TitanApi_Starting)
	{
		Pool_Fetch();
	}
}

public void OnMapEnd()
{
	Run_Reset();
	SideQuest_OnMapEnd();
}

public void OnClientDisconnect(int client)
{
	Settings_Reset(client);
	SideQuest_OnClientDisconnect(client);
}

/** The escorted Civilian walks through its own commands (sidequest-escort.sp). */
public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	if (!g_bSqBot[client])
	{
		return Plugin_Continue;
	}
	return SideQuestEscort_RunCmd(client, buttons, vel, angles);
}

/** Money magnet: credit packs as they drop and go (sidequest-mvm-credits.sp). */
public void OnEntityCreated(int entity, const char[] classname)
{
	SideQuestMvM_OnEntityCreated(entity, classname);
}

public void OnEntityDestroyed(int entity)
{
	SideQuestMvM_OnEntityDestroyed(entity);
}

public void TitanAPI_OnReady()
{
	Pool_Fetch();
}

public void TitanAPI_OnBootstrap()
{
	Pool_OnBootstrap();
}

public void TitanAPI_OnPlayerLoaded(int client, bool fromCache)
{
	Settings_Load(client);
}

public void TitanAPI_OnPlayerSectionUpdated(int client, const char[] section)
{
	if (StrEqual(section, "settings"))
	{
		Settings_Load(client);
	}
}

public void TitanAPI_OnNotice(int client, const char[] kind, JSONObject data)
{
	if (StrEqual(kind, "missions.rewarded"))
	{
		Notices_Rewarded(client, data);
	}
	else if (StrEqual(kind, "sidequests.rewarded"))
	{
		SideQuestHud_Rewarded(client, data);
	}
}

public void TitanAPI_OnEventResult(const char[] eventId, const char[] type, const char[] steamId64, TitanEventStatus status, const char[] code, JSONObject result)
{
	if (StrEqual(type, TITAN_EV_MISSIONS_COMPLETE))
	{
		Notices_OnResult(status, code);
	}
	else if (StrEqual(type, TITAN_EV_SIDEQUESTS_COMPLETE) || StrEqual(type, TITAN_EV_SIDEQUESTS_START))
	{
		SideQuestApi_OnResult(type, status, code);
	}
}
