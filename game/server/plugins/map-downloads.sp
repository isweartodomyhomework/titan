// map-downloads: per-map client downloads for MvM missions that bring their own icons, models, sounds and upgrade
// lists (titantf/titan#962). At every map start it adds the files listed for the current map to the downloads
// table, so players fetch them from the FastDL (sv_downloadurl) when they join that map, and only that map.
//
// The list is configs/map-downloads.txt, which game/server/setup-potato-memes.sh writes from
// game/custom/mvm/potato-memes/content.txt: one file per line, tab separated, the map first and the file last
// (`<map>\t...\t<path>`); `#` and `//` lines are comments. Maps (`maps/...`) are left out: the game sends the map
// itself. A listed file the server lacks is skipped, so a player never waits for a file nobody can send.
// Built by setup.sh with TITAN_GAMEMODES=mvm.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <titan/version>

public Plugin myinfo =
{
	name        = "Map downloads",
	author      = "titan.tf",
	description = "Adds the files a map's missions need to the downloads table",
	version     = TITAN_VERSION,
	url         = "https://github.com/titantf/titan"
};

#define LIST_PATH "configs/map-downloads.txt"

public void OnMapStart()
{
	char file[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, file, sizeof(file), LIST_PATH);
	File handle = OpenFile(file, "r");
	if (handle == null)
	{
		return;
	}
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	GetMapDisplayName(map, map, sizeof(map));

	char line[PLATFORM_MAX_PATH * 3], first[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	int added = 0, missing = 0;
	while (handle.ReadLine(line, sizeof(line)))
	{
		TrimString(line);
		if (line[0] == '\0' || line[0] == '#' || (line[0] == '/' && line[1] == '/'))
		{
			continue;
		}
		int tab = FindCharInString(line, '\t');
		int last = FindCharInString(line, '\t', true);
		if (tab <= 0 || last <= 0)
		{
			continue;
		}
		strcopy(first, tab + 1 < sizeof(first) ? tab + 1 : sizeof(first), line);
		if (!StrEqual(first, map, false))
		{
			continue;
		}
		strcopy(path, sizeof(path), line[last + 1]);
		if (path[0] == '\0' || StrContains(path, "maps/", false) == 0)
		{
			continue;
		}
		if (FileExists(path, true))
		{
			AddFileToDownloadsTable(path);
			added++;
		}
		else
		{
			missing++;
		}
	}
	delete handle;
	if (added > 0 || missing > 0)
	{
		LogMessage("%s: %d files added to the downloads table, %d listed but not on the server", map, added, missing);
	}
}
