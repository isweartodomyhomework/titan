// titan-episodes: the next Machine Attacks episode starts when one ends (titantf/titan#643).
//
// At its end a Machine Attacks map sends the server "changelevel mvm_ma_ep8_3" through a
// point_servercommand. titan-lock keeps that entity off, as a map must not run console commands, and
// the map of that name is an old version or not here. This plugin reads the ask and never runs it:
// from an mvm_ma_ map, a changelevel to an episode of the rotation, it changes to the rotation's
// version of that episode. Of the other texts, it only sets the settings in g_sSettings to 0 or 1
// itself. It blocks nothing: the rest stays refused because titan-lock (TITAN_LOCK=1) keeps the
// server commands of maps off.
//
// A map vote or sm_setnextmap wins over the episode. titan-mapfetch knows who picked the next map
// and keeps it in data/titan-map.txt (titantf/titan#714). Until somebody picks one, sm_nextmap is the
// next episode too, so "nextmap" tells players the right map. Built by setup.sh with TITAN_GAMEMODES=mvm.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <titan/version>
#include <sdktools>
#include <dhooks>
#include <titan/common/tag>

#define MAP_LEN 64
// Until the change: an RTV (2 s) or an admin's sm_map (3 s) that is under way goes first.
#define CHANGE_SECONDS 5
// variant_t on the 32-bit server: 20 bytes, fieldType behind the value (12) and the entity handle (4).
// A 64-bit server has other sizes, so OnPluginStart stops there.
#define VARIANT_SIZE 20
#define VARIANT_TYPE 16
#define FIELD_STRING 2

// The spells of episode 10b and the grappling hook of episode 13. unload_gamemodes.cfg turns them
// off on every map. The other settings the maps send are TF2's own values or cheats.
static const char g_sSettings[][] = { "tf_spells_enabled", "tf_grapplinghook_enable" };

DynamicHook g_hAcceptInput;
char g_sEpisode[MAP_LEN]; // the rotation's map of the episode that was asked for
int g_iSeconds;           // since the ask, or since the last vote
Handle g_hChange;
char g_sUnknown[128];     // the last ask for an episode the rotation does not have (logged once)
char g_sBadName[256];     // the last picked name that is not a map name (logged once)

public Plugin myinfo =
{
	name = "Titan Episodes",
	author = "Titan",
	description = "Starts the next Machine Attacks episode",
	version = TITAN_VERSION,
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	// gamedata/titan-episodes.txt: 4 on a 32-bit server, 8 on a 64-bit one, nothing on an unknown one.
	GameData layout = new GameData("titan-episodes");
	int pointer = layout == null ? -1 : layout.GetOffset("sizeof(void *)");
	delete layout;
	if (pointer != 4)
	{
		SetFailState("only for the 32-bit server: the AcceptInput value is read with its 32-bit layout (pointer size %d)", pointer);
	}
	GameData gamedata = new GameData("sdktools.games");
	int offset = gamedata == null ? -1 : gamedata.GetOffset("AcceptInput");
	delete gamedata;
	if (offset == -1)
	{
		SetFailState("SourceMod's sdktools.games has no AcceptInput offset");
	}
	// bool CBaseEntity::AcceptInput(const char *input, CBaseEntity *activator, CBaseEntity *caller, variant_t value, int output)
	g_hAcceptInput = new DynamicHook(offset, HookType_Entity, ReturnType_Bool, ThisPointer_CBaseEntity);
	g_hAcceptInput.AddParam(HookParamType_CharPtr);
	g_hAcceptInput.AddParam(HookParamType_CBaseEntity);
	g_hAcceptInput.AddParam(HookParamType_CBaseEntity);
	g_hAcceptInput.AddParam(HookParamType_Object, VARIANT_SIZE, DHookPass_ByVal | DHookPass_ODTOR | DHookPass_OCTOR | DHookPass_OASSIGNOP);
	g_hAcceptInput.AddParam(HookParamType_Int);

	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "point_servercommand")) != -1)
	{
		g_hAcceptInput.HookEntity(Hook_Pre, entity, OnAcceptInput);
	}
}

public void OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "point_servercommand"))
	{
		g_hAcceptInput.HookEntity(Hook_Pre, entity, OnAcceptInput);
	}
}

public void OnConfigsExecuted()
{
	// titan-mapfetch writes who picked the next map one frame after the configs.
	CreateTimer(1.0, Timer_NextEpisode, _, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_NextEpisode(Handle timer)
{
	char here[16], map[MAP_LEN];
	if (OnEpisode(here, sizeof(here)) && !PickedMap(map, sizeof(map)) && RotationMap(here, true, map, sizeof(map)))
	{
		SetNextMap(map);
	}
	return Plugin_Stop;
}

public void OnMapEnd()
{
	delete g_hChange;
	g_sUnknown[0] = '\0';
	g_sBadName[0] = '\0';
}

public MRESReturn OnAcceptInput(int entity, DHookReturn hReturn, DHookParam hParams)
{
	char text[128], here[16], asked[16];
	if (hParams.IsNull(1))
	{
		return MRES_Ignored;
	}
	hParams.GetString(1, text, sizeof(text));
	if (!StrEqual(text, "Command", false) || hParams.GetObjectVar(4, VARIANT_TYPE, ObjectValueType_Int) != FIELD_STRING
		|| !OnEpisode(here, sizeof(here)))
	{
		return MRES_Ignored;
	}
	hParams.GetObjectVarString(4, 0, ObjectValueType_String, text, sizeof(text));
	TrimString(text);
	if (strncmp(text, "changelevel ", 12, false) != 0 || !EpisodeOf(text[12], asked, sizeof(asked)))
	{
		if (!Setting(text))
		{
			return MRES_Ignored; // the game refuses it
		}
		hReturn.Value = true;
		return MRES_Supercede;
	}
	// The same episode: episode 14 asks for itself after a lost round. TF2 starts that round again.
	if (g_hChange == null && !StrEqual(asked, here))
	{
		EpisodeEnded(text[12], asked, here);
	}
	hReturn.Value = true;
	return MRES_Supercede;
}

// "tf_spells_enabled 1": a setting of g_sSettings to 0 or 1 is set, nothing else. Logged only when it
// changes, as a map may send it again and again.
bool Setting(const char[] text)
{
	char parts[3][48];
	if (ExplodeString(text, " ", parts, sizeof(parts), sizeof(parts[])) != 2
		|| !(StrEqual(parts[1], "0") || StrEqual(parts[1], "1")))
	{
		return false;
	}
	for (int i = 0; i < sizeof(g_sSettings); i++)
	{
		ConVar setting = StrEqual(parts[0], g_sSettings[i]) ? FindConVar(parts[0]) : null;
		if (setting != null)
		{
			if (setting.IntValue != StringToInt(parts[1]))
			{
				setting.SetString(parts[1]);
				LogMessage("the map sets %s", text);
			}
			return true;
		}
	}
	return false;
}

// The episode that is played. False on any map that is not mvm_ma_.
bool OnEpisode(char[] id, int maxlen)
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	return strncmp(map, "mvm_ma_", 7) == 0 && EpisodeOf(map, id, maxlen);
}

// "7" for mvm_ma_ep7_3_v3, "12b1" for mvm_ma_ep12b1_4. False for any other name.
bool EpisodeOf(const char[] map, char[] id, int maxlen)
{
	static const char prefixes[][] = { "mvm_ma_ep", "mvm_machine_attacks_ep" };
	for (int i = 0; map[i] != '\0'; i++)
	{
		if (!IsCharAlpha(map[i]) && !IsCharNumeric(map[i]) && map[i] != '_')
		{
			return false;
		}
	}
	for (int i = 0; i < sizeof(prefixes); i++)
	{
		int len = strlen(prefixes[i]);
		if (strncmp(map, prefixes[i], len) == 0 && IsCharNumeric(map[len]))
		{
			if (SplitString(map[len], "_", id, maxlen) == -1)
			{
				strcopy(id, maxlen, map[len]);
			}
			return true;
		}
	}
	return false;
}

// An episode out of the rotation (missions-pulled.txt, titantf/titan#936: episode 12) gives the one
// after this map, so episode 11 goes on to 12b1 instead of staying.
void EpisodeEnded(const char[] ask, const char[] asked, const char[] here)
{
	bool skipped = !RotationMap(asked, false, g_sEpisode, sizeof(g_sEpisode));
	if (skipped && !RotationMap(here, true, g_sEpisode, sizeof(g_sEpisode)))
	{
		if (!StrEqual(ask, g_sUnknown))
		{
			strcopy(g_sUnknown, sizeof(g_sUnknown), ask);
			LogMessage("the map asks for %s: the rotation has no such episode on disk", ask);
		}
		return;
	}
	if (skipped)
	{
		LogMessage("the episode ended: the map asks for %s, not in the rotation, so the next one: %s", ask, g_sEpisode);
	}
	else
	{
		LogMessage("the episode ended: the map asks for %s, the rotation has %s", ask, g_sEpisode);
	}
	g_iSeconds = 0;
	g_hChange = CreateTimer(1.0, Timer_Change, _, TIMER_REPEAT);
}

// The map of an episode in the mapcycle file, or of the one after it (the first one after the last).
// Not ReadMapList(): it keeps its first look at which maps are on disk for as long as the file stays
// the same.
bool RotationMap(const char[] episode, bool after, char[] map, int maxlen)
{
	char path[PLATFORM_MAX_PATH], line[256], id[16];
	FindConVar("mapcyclefile").GetString(line, sizeof(line));
	FormatEx(path, sizeof(path), "cfg/%s", line);
	File file = OpenFile(path, "r");
	if (file == null)
	{
		return false;
	}
	bool passed;
	map[0] = '\0';
	while (file.ReadLine(line, sizeof(line)))
	{
		TrimString(line);
		if (!EpisodeOf(line, id, sizeof(id)))
		{
			continue;
		}
		bool same = StrEqual(id, episode);
		if (IsMapValid(line) && (after ? passed || map[0] == '\0' : same))
		{
			strcopy(map, maxlen, line);
			if (passed || !after)
			{
				break;
			}
		}
		passed = passed || same;
	}
	delete file;
	return map[0] != '\0';
}

public Action Timer_Change(Handle timer)
{
	char map[MAP_LEN];
	if (IsVoteInProgress())
	{
		g_iSeconds = 0; // the vote may pick the map
		return Plugin_Continue;
	}
	bool picked = PickedMap(map, sizeof(map));
	if (!picked)
	{
		strcopy(map, sizeof(map), g_sEpisode);
	}
	if (++g_iSeconds == 1)
	{
		PrintToChatAll("%sEpisode finished. Next map: %s", TITAN_TAG, map);
	}
	// A picked map may still download. When that fails, titan-mapfetch drops the pick.
	if (g_iSeconds < CHANGE_SECONDS || !IsMapValid(map))
	{
		return Plugin_Continue;
	}
	g_hChange = null;
	if (!ValidName(map)) // PickedMap and RotationMap give only map names; this is the last check
	{
		LogMessage("no change to \"%s\": not a map name", map);
		return Plugin_Stop;
	}
	LogMessage("next map: %s (%s)", map, picked ? "picked by a vote or an admin" : "next episode");
	SetNextMap(map);
	ServerCommand("changelevel %s", map);
	return Plugin_Stop;
}

// The next map when somebody picked it: next= is a pick of this map; a pick of an earlier map that
// was not played yet has only its reason in why=. A name that is not a map name is logged and skipped.
bool PickedMap(char[] map, int maxlen)
{
	char path[PLATFORM_MAX_PATH], line[256], name[256];
	BuildPath(Path_SM, path, sizeof(path), "data/titan-map.txt");
	File file = OpenFile(path, "r");
	if (file == null)
	{
		return false;
	}
	bool earlier;
	while (file.ReadLine(line, sizeof(line)))
	{
		TrimString(line);
		if (strncmp(line, "next=", 5) == 0)
		{
			strcopy(name, sizeof(name), line[5]);
		}
		else if (strncmp(line, "why=map vote", 12) == 0 || strncmp(line, "why=set next map", 16) == 0)
		{
			earlier = true;
		}
	}
	delete file;
	map[0] = '\0';
	if (name[0] == '\0' && earlier)
	{
		GetNextMap(name, sizeof(name));
	}
	if (name[0] == '\0')
	{
		return false;
	}
	if (!ValidName(name))
	{
		if (!StrEqual(name, g_sBadName))
		{
			strcopy(g_sBadName, sizeof(g_sBadName), name);
			LogMessage("skipped the picked map \"%s\": not a map name", name);
		}
		return false;
	}
	strcopy(map, maxlen, name);
	return true;
}

// The same rule as titan-mapfetch's ValidName: letters, digits, "_", "-" and ".", no "..".
bool ValidName(const char[] map)
{
	int len = strlen(map);
	if (len == 0 || len >= MAP_LEN || StrContains(map, "..") != -1)
	{
		return false;
	}
	for (int i = 0; i < len; i++)
	{
		int c = map[i];
		if (!(IsCharAlpha(c) || IsCharNumeric(c) || c == '_' || c == '-' || c == '.'))
		{
			return false;
		}
	}
	return true;
}
