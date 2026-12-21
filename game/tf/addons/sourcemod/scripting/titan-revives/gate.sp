// Where revive markers run (#901): titan_revive_enabled, the titan-modes mode
// and the map. On by default in MvM and on normal objective servers; off in
// boss modes (Freak Fortress 2, Saxton Hale, Dodgeball), Slender Fortress and
// the other modes where a revive breaks the game, and on arena maps.

/** sm_servertype / titan-modes game mode words where revives never run with titan_revive_enabled 1. */
static char s_BlockedGamemodes[][] =
{
	"Freak", "FF2", "VSH", "Saxton", "Slender", "Dodge", "Deathrun", "Prop Hunt",
	"Jail", "Zombie", "Hidden", "Hunted", "Boss", "Arena", "Ware", "Minigame", "SCP"
};

/** Recomputes g_bActive; on a change it logs why and, when off, removes this plugin's markers. */
void Gate_Update()
{
	char reason[128];
	bool active = Gate_Allows(reason, sizeof(reason));
	if (active == g_bActive)
	{
		return;
	}
	g_bActive = active;
	if (active)
	{
		LogMessage("Revive markers are on");
		return;
	}
	LogMessage("Revive markers are off: %s", reason);
	Markers_RemoveAllOwn();
	for (int client = 1; client <= MaxClients; client++)
	{
		Prompt_Stop(client);
	}
}

/** Do revive markers run here? `reason` says why not. */
bool Gate_Allows(char[] reason, int maxlen)
{
	int setting = g_cvEnabled.IntValue;
	if (setting <= 0)
	{
		strcopy(reason, maxlen, "titan_revive_enabled is 0");
		return false;
	}
	if (setting >= 2)
	{
		return true;
	}
	if (FindEntityByClassname(-1, "tf_logic_arena") != -1)
	{
		strcopy(reason, maxlen, "arena map");
		return false;
	}
	char gamemode[128];
	TitanMode_ReadGamemode(gamemode, sizeof(gamemode));
	for (int i = 0; i < sizeof(s_BlockedGamemodes); i++)
	{
		if (StrContains(gamemode, s_BlockedGamemodes[i], false) != -1)
		{
			FormatEx(reason, maxlen, "game mode %s", gamemode);
			return false;
		}
	}
	if (LibraryExists("titan-modes") && GetFeatureStatus(FeatureType_Native, "TitanMode_GetId") == FeatureStatus_Available)
	{
		char id[64];
		if (TitanMode_GetId(id, sizeof(id)) && id[0] != '\0' && !Gate_ModeListed(id))
		{
			FormatEx(reason, maxlen, "mode %s is not in titan_revive_modes", id);
			return false;
		}
	}
	return true;
}

static bool Gate_ModeListed(const char[] id)
{
	char list[512], ids[24][64];
	g_cvModes.GetString(list, sizeof(list));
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
