// titan-mvm: a random mission on every MvM map (legacy mvm_helper.sp +
// MvM_LoadRandomMission in titan/gamemode/mvm.sp). The map list ("MvM" map
// list, mvm_* maps) is matched with the stock popfiles plus those of
// scripts/population/ (setup.sh installs the Machine Attacks popfiles there);
// each popfile belongs to the map with the longest name it contains. On map
// start one popfile of the current map is chosen with `tf_mvm_popfile`.
//
// rafmod refuses every mission name in the first ten seconds of a map until
// somebody votes for one (it takes the start of the map for a vote), so a fresh
// server kept the map's default mission and Attack on Teufort maps had no
// robots (#612). Such a command waits here until those seconds are over.

#define POPULATION_PATH "scripts/population/"
#define RAFMOD_VOTE_WINDOW 10.5

StringMap g_hPopfiles;   // map name → ArrayList of popfile names
ArrayList g_hMvmMaps;    // known mvm_* maps

static char g_sWaitingPopfile[PLATFORM_MAX_PATH];
static Handle g_hWaitingPopfile;

static const char g_sStockPopfiles[][] =
{
	"mvm_bigrock", "mvm_bigrock_advanced1", "mvm_bigrock_advanced2", "mvm_coaltown", "mvm_coaltown_intermediate",
	"mvm_coaltown_intermediate2", "mvm_coaltown_advanced", "mvm_coaltown_advanced2", "mvm_decoy",
	"mvm_decoy_intermediate", "mvm_decoy_intermediate2", "mvm_decoy_advanced", "mvm_decoy_advanced2",
	"mvm_decoy_advanced3", "mvm_ghost_town", "mvm_ghost_town_666", "mvm_mannworks", "mvm_mannworks_intermediate",
	"mvm_mannworks_intermediate2", "mvm_mannworks_advanced", "mvm_mannworks_expert1", "mvm_mannworks_ironman",
	"mvm_mannhattan", "mvm_mannhattan_advanced1", "mvm_mannhattan_advanced2", "mvm_rottenburg",
	"mvm_rottenburg_advanced1", "mvm_rottenburg_advanced2"
};

void Mission_Init()
{
	g_hPopfiles = new StringMap();
	g_hMvmMaps = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	Mission_GenerateMapData();
	AddCommandListener(Mission_OnPopfileCommand, "tf_mvm_popfile");
}

/** Keeps the last mission asked for in rafmod's first ten seconds for later. */
Action Mission_OnPopfileCommand(int client, const char[] command, int argc)
{
	float wait = RAFMOD_VOTE_WINDOW - GetGameTime();
	if (client != 0 || argc < 1 || wait <= 0.0 || FindConVar("sig_banned_missions_file") == null)
	{
		return Plugin_Continue;
	}
	GetCmdArg(1, g_sWaitingPopfile, sizeof(g_sWaitingPopfile));
	if (g_hWaitingPopfile == null)
	{
		g_hWaitingPopfile = CreateTimer(wait, Mission_LoadWaiting);
	}
	return Plugin_Stop;
}

Action Mission_LoadWaiting(Handle timer)
{
	g_hWaitingPopfile = null;
	ServerCommand("tf_mvm_popfile %s", g_sWaitingPopfile);
	return Plugin_Stop;
}

void Mission_OnMapEnd()
{
	delete g_hWaitingPopfile;
}

void Mission_GenerateMapData()
{
	int serial = -1;
	ArrayList mapList = view_as<ArrayList>(ReadMapList(null, serial, "MvM", MAPLIST_FLAG_MAPSFOLDER | MAPLIST_FLAG_NO_DEFAULT));
	if (mapList == null)
	{
		return;
	}
	Regex mvm = new Regex("^mvm_.*");
	char map[PLATFORM_MAX_PATH];
	for (int i = 0; i < mapList.Length; i++)
	{
		mapList.GetString(i, map, sizeof(map));
		if (mvm.Match(map) > 0 && g_hMvmMaps.FindString(map) == -1)
		{
			g_hMvmMaps.PushString(map);
			g_hPopfiles.SetValue(map, new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH)));
		}
	}
	delete mapList;

	for (int i = 0; i < sizeof(g_sStockPopfiles); i++)
	{
		Mission_AddPopfile(g_sStockPopfiles[i]);
	}
	if (!DirExists(POPULATION_PATH, true))
	{
		delete mvm;
		return;
	}
	DirectoryListing dir = OpenDirectory(POPULATION_PATH, true);
	if (dir != null)
	{
		char file[PLATFORM_MAX_PATH];
		FileType type;
		while (dir.GetNext(file, sizeof(file), type))
		{
			int len = strlen(file);
			if (type == FileType_File && len > 4 && mvm.Match(file) > 0 && StrEqual(file[len - 4], ".pop", false))
			{
				file[len - 4] = '\0';
				Mission_AddPopfile(file);
			}
		}
		delete dir;
	}
	delete mvm;
}

/** The popfile belongs to the known map with the longest name it contains. */
void Mission_AddPopfile(const char[] popfile)
{
	int best = -1;
	int bestLen = -1;
	char map[PLATFORM_MAX_PATH];
	for (int i = 0; i < g_hMvmMaps.Length; i++)
	{
		g_hMvmMaps.GetString(i, map, sizeof(map));
		int len = strlen(map);
		if (StrContains(popfile, map) != -1 && len > bestLen)
		{
			best = i;
			bestLen = len;
		}
	}
	if (best == -1)
	{
		LogMessage("No map found for %s", popfile);
		return;
	}
	g_hMvmMaps.GetString(best, map, sizeof(map));
	ArrayList list;
	if (g_hPopfiles.GetValue(map, list) && list.FindString(popfile) == -1)
	{
		list.PushString(popfile);
	}
}

/** Legacy MvM_LoadRandomMission: `tf_mvm_popfile <random popfile of this map>`. */
void Mission_LoadRandom()
{
	if (!Mvm_Playing())
	{
		return;
	}
	char current[PLATFORM_MAX_PATH], map[PLATFORM_MAX_PATH];
	GetCurrentMap(current, sizeof(current));
	// Attack on Teufort chooses the missions of the normal maps itself.
	if (StrContains(current, "mvm_") != 0)
	{
		return;
	}
	for (int i = 0; i < g_hMvmMaps.Length; i++)
	{
		g_hMvmMaps.GetString(i, map, sizeof(map));
		if (StrContains(map, current) == -1)
		{
			continue;
		}
		ArrayList list;
		if (g_hPopfiles.GetValue(map, list) && list.Length > 0)
		{
			char popfile[PLATFORM_MAX_PATH];
			list.GetString(GetRandomInt(0, list.Length - 1), popfile, sizeof(popfile));
			ServerCommand("tf_mvm_popfile %s", popfile);
			LogMessage("Updated mission to '%s'.", popfile);
		}
		return;
	}
	LogError("titan-mvm: no mission list for %s", current);
}
