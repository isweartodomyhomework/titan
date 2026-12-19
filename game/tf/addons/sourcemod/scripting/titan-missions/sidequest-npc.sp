// titan-missions: the side quests' fake clients (#865), from Renown's
// sidequest_engineers.inc: friendly Engineers for "protect the Engineers" and
// the Civilian of the escort. Each is a fake client on the owner team with
// raised max health and an outline; the enemy team can shoot it. They are
// kicked when the quest ends, the map ends or the plugin unloads.

char g_sSqNpcNames[SQ_MAX_NPCS][] = { "Engineer A", "Engineer B", "Engineer C" };
int g_iSqNpcUserId[SQ_MAX_NPCS];
int g_iSqNpcMost[SQ_MAX_NPCS];    // max health
int g_iSqNpcCount;
bool g_bSqCivilianReady;          // the model file is on the server (checked after the config)

void SideQuestNpc_OnMapStart()
{
	g_iSqNpcCount = 0;
	for (int slot = 0; slot < SQ_MAX_NPCS; slot++)
	{
		g_iSqNpcUserId[slot] = 0;
	}
	g_bSqCivilianReady = false;
}

// The Civilian's skins: the titan content pack keeps them here (content-pack.txt).
#define SQ_CIVILIAN_MATERIALS "materials/models/player/civilian_vip"

/** After the server's config: is the Civilian's model on this server? */
void SideQuestNpc_CheckModel()
{
	char model[PLATFORM_MAX_PATH];
	g_cvSqCivilianModel.GetString(model, sizeof(model));
	g_bSqCivilianReady = model[0] != '\0' && FileExists(model, true);
	if (g_bSqCivilianReady)
	{
		PrecacheModel(model, true);
		SideQuestNpc_AddDownloads(model);
	}
}

/**
 * Players without the titan content pack fetch the Civilian from FastDL when they join:
 * the model's own files next to the .mdl and its skins.
 */
static void SideQuestNpc_AddDownloads(const char[] model)
{
	char base[PLATFORM_MAX_PATH], file[PLATFORM_MAX_PATH];
	strcopy(base, sizeof(base), model);
	int dot = FindCharInString(base, '.', true);
	if (dot != -1)
	{
		base[dot] = '\0';
	}
	char ext[][] = { ".mdl", ".vvd", ".phy", ".dx80.vtx", ".dx90.vtx", ".sw.vtx" };
	for (int i = 0; i < sizeof(ext); i++)
	{
		FormatEx(file, sizeof(file), "%s%s", base, ext[i]);
		if (FileExists(file, true))
		{
			AddFileToDownloadsTable(file);
		}
	}
	SideQuestNpc_AddFolder(SQ_CIVILIAN_MATERIALS, 0);
}

static void SideQuestNpc_AddFolder(const char[] folder, int depth)
{
	DirectoryListing dir = OpenDirectory(folder, true);
	if (dir == null)
	{
		return;
	}
	char name[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	FileType type;
	while (dir.GetNext(name, sizeof(name), type))
	{
		if (name[0] == '.')
		{
			continue;
		}
		FormatEx(path, sizeof(path), "%s/%s", folder, name);
		if (type == FileType_Directory && depth < 2)
		{
			SideQuestNpc_AddFolder(path, depth + 1);
		}
		else if (type == FileType_File)
		{
			AddFileToDownloadsTable(path);
		}
	}
	delete dir;
}

/** The client of slot `slot`, 0 when it is gone. */
int SideQuestNpc_Get(int slot)
{
	int userId = g_iSqNpcUserId[slot];
	return userId != 0 ? GetClientOfUserId(userId) : 0;
}

/** Alive, in game and still on the owner team. */
bool SideQuestNpc_Standing(int slot)
{
	int bot = SideQuestNpc_Get(slot);
	return bot > 0 && IsClientInGame(bot) && IsPlayerAlive(bot) && GetClientTeam(bot) == g_iSqTeam;
}

/** Raises TF2's own max health (so Medics and dispensers heal it up) and fills it. */
static void SideQuestNpc_SetHealth(int bot, int health)
{
	char code[128];
	FormatEx(code, sizeof(code), "self.AddCustomAttribute(\"max health additive bonus\", %d, -1)", health - 125);
	SetVariantString(code);
	AcceptEntityInput(bot, "RunScriptCode");
	if (HasEntProp(bot, Prop_Data, "m_iMaxHealth"))
	{
		SetEntProp(bot, Prop_Data, "m_iMaxHealth", health);
	}
	SetEntityHealth(bot, health);
}

/**
 * Puts a fake client named `name` on the owner team at `spot` with `health`.
 * `civilian` dresses it as the Civilian. Returns the slot, or -1.
 */
int SideQuestNpc_Spawn(const char[] name, const float spot[3], int health, bool civilian)
{
	if (g_iSqNpcCount >= SQ_MAX_NPCS)
	{
		return -1;
	}
	int bot = CreateFakeClient(name);
	if (bot <= 0 || bot > MaxClients)
	{
		return -1;
	}
	g_bSqBot[bot] = true;
	ChangeClientTeam(bot, g_iSqTeam);
	TF2_SetPlayerClass(bot, TFClass_Engineer, false, true);
	TF2_RespawnPlayer(bot);
	if (civilian)
	{
		char model[PLATFORM_MAX_PATH];
		g_cvSqCivilianModel.GetString(model, sizeof(model));
		TF2_RemoveAllWeapons(bot);
		SetVariantString(model);
		AcceptEntityInput(bot, "SetCustomModel");
		if (HasEntProp(bot, Prop_Send, "m_bUseClassAnimations"))
		{
			SetEntProp(bot, Prop_Send, "m_bUseClassAnimations", 1);
		}
	}
	float zero[3];
	TeleportEntity(bot, spot, NULL_VECTOR, zero);
	SideQuestNpc_SetHealth(bot, health);
	if (HasEntProp(bot, Prop_Send, "m_bGlowEnabled"))
	{
		SetEntProp(bot, Prop_Send, "m_bGlowEnabled", 1);
	}
	int slot = g_iSqNpcCount++;
	g_iSqNpcUserId[slot] = GetClientUserId(bot);
	g_iSqNpcMost[slot] = health;
	return slot;
}

/** Standing NPCs; `fallen` gets the first slot that is down or gone (-1 when none). */
int SideQuestNpc_CountStanding(int &fallen)
{
	fallen = -1;
	int standing = 0;
	for (int slot = 0; slot < g_iSqNpcCount; slot++)
	{
		if (SideQuestNpc_Standing(slot))
		{
			standing++;
		}
		else if (fallen == -1)
		{
			fallen = slot;
		}
	}
	return standing;
}

/** Health of a slot, 0 when it is down. */
int SideQuestNpc_Health(int slot)
{
	if (!SideQuestNpc_Standing(slot))
	{
		return 0;
	}
	return GetClientHealth(SideQuestNpc_Get(slot));
}

/** Max health of a slot. */
int SideQuestNpc_Most(int slot)
{
	return g_iSqNpcMost[slot];
}

/** Owners near any standing NPC become contributors; returns how many owners are near slot `slot`. */
int SideQuestNpc_MarkNear(int slot, float radius)
{
	int bot = SideQuestNpc_Get(slot);
	if (bot <= 0 || !IsClientInGame(bot) || !IsPlayerAlive(bot))
	{
		return 0;
	}
	float at[3];
	GetClientAbsOrigin(bot, at);
	int near = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!SideQuest_IsLiving(client, g_iSqTeam))
		{
			continue;
		}
		float pos[3];
		GetClientAbsOrigin(client, pos);
		if (GetVectorDistance(pos, at) <= radius)
		{
			near++;
			g_bSqContributor[client] = true;
		}
	}
	return near;
}

void SideQuestNpc_RemoveAll()
{
	for (int slot = 0; slot < SQ_MAX_NPCS; slot++)
	{
		int bot = SideQuestNpc_Get(slot);
		g_iSqNpcUserId[slot] = 0;
		if (bot > 0 && IsClientInGame(bot) && IsFakeClient(bot))
		{
			KickClient(bot, "Side quest over");
		}
	}
	g_iSqNpcCount = 0;
}

/** Plugin unload: kick every fake client this plugin made, also ones a reload forgot. */
void SideQuestNpc_OnPluginEnd()
{
	SideQuestNpc_RemoveAll();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bSqBot[client] && IsClientInGame(client) && IsFakeClient(client))
		{
			KickClient(client, "Side quest over");
		}
	}
}
