// titan-legends: where a neutral legend may come (#862, neutral.sp): CTF, CP,
// KOTH or payload maps with a nav mesh, in a running round, and in no
// titan-modes mode but those of titan_legends_normal_modes; and the bots on
// the server (the quota neutral.sp pins while its bots are out).

/** titan_legends_normal_modes (neutral.sp Neutral_Init). */
ConVar g_cvNeutralModes;

/** This map and round can have a neutral legend: CTF, CP, KOTH or payload, running, a nav mesh, an allowed mode. */
bool Neutral_MapAllows(char[] reason, int maxlen)
{
	if (!Neutral_PlaceAllows(reason, maxlen))
	{
		return false;
	}
	if (GameRules_GetRoundState() != RoundState_RoundRunning || GameRules_GetProp("m_bInWaitingForPlayers") != 0
		|| GameRules_GetProp("m_bInSetup") != 0)
	{
		strcopy(reason, maxlen, "the round is not running");
		return false;
	}
	return Neutral_ModeAllows(reason, maxlen);
}

/** The map can have a neutral legend: CTF, CP, KOTH or payload with a nav mesh (Legend Eggs too). */
bool Neutral_PlaceAllows(char[] reason, int maxlen)
{
	int type = GameRules_GetProp("m_nGameType");
	if (type < 1 || type > 3 || GameRules_GetProp("m_bPlayingMannVsMachine") != 0)
	{
		strcopy(reason, maxlen, "not a CTF, CP, KOTH or payload map");
		return false;
	}
	if (!Neutral_HasNav())
	{
		strcopy(reason, maxlen, "the map has no nav mesh (bots cannot move)");
		return false;
	}
	return true;
}

/** No titan-modes mode runs, or one of titan_legends_normal_modes (Legend Eggs too). */
bool Neutral_ModeAllows(char[] reason, int maxlen)
{
	if (LibraryExists("titan-modes") && GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		char id[64];
		if (TitanMode_GetId(id, sizeof(id)) && id[0] != '\0' && !Neutral_ModeAllowed(id))
		{
			FormatEx(reason, maxlen, "mode %s is not in titan_legends_normal_modes", id);
			return false;
		}
	}
	return true;
}

static bool Neutral_HasNav()
{
	char map[PLATFORM_MAX_PATH], nav[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	FormatEx(nav, sizeof(nav), "maps/%s.nav", map);
	return FileExists(nav, true);
}

static bool Neutral_ModeAllowed(const char[] id)
{
	char list[256], ids[16][64];
	g_cvNeutralModes.GetString(list, sizeof(list));
	int count = ExplodeString(list, " ", ids, sizeof(ids), sizeof(ids[]));
	for (int i = 0; i < count; i++)
	{
		TrimString(ids[i]);
		if (ids[i][0] != '\0' && StrEqual(ids[i], id, false))
		{
			return true;
		}
	}
	return false;
}

int Neutral_CountBots()
{
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && IsFakeClient(client) && !IsClientSourceTV(client) && !IsClientReplay(client))
		{
			count++;
		}
	}
	return count;
}
