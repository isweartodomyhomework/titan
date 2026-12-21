// titan-missions: side quest director (#865, #670). Starts one side quest at
// a time: at random during a match (titan_sidequests_random 1, #670) or by
// the root-only `sm_sidequest`. Never the same kind twice in a row, only
// kinds this map and server can host, never while a Team Contract runs or in
// the blocked game modes. A side quest never changes the match result: when
// it fails only its reward is lost. Ends with the round, the map or the plugin.

#define SQ_DRAW_CHECK 10.0

void SideQuest_Init()
{
	SideQuest_InitState();
	RegAdminCmd("sm_sidequest", Command_SideQuest, ADMFLAG_ROOT, "Start or stop a side quest now: <escort|protect|defend|destroy|capture|extract|line|crits|noupgrades|random|stop> [red|blue]");
	HookEvent("player_death", SideQuest_OnPlayerDeath);
	HookEvent("teamplay_round_win", SideQuest_OnRoundEnd);
	HookEvent("teamplay_round_stalemate", SideQuest_OnRoundEnd);
	SideQuestNoUpgrades_Init();
}

void SideQuest_OnMapStart()
{
	g_iSqKind = SQ_KIND_NONE;
	g_iSqLastKind = SQ_KIND_NONE;
	g_hSqTimer = null;
	g_flSqNextDraw = 0.0;
	SideQuestZone_OnMapStart();
	SideQuestNpc_OnMapStart();
	SideQuestHud_OnMapStart();
	SideQuestBar_OnMapStart();
	SideQuestEscort_Reset();
	CreateTimer(SQ_DRAW_CHECK, SideQuest_DrawTimer, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** The settings are read here: map start runs before the server's config. */
void SideQuest_OnConfigsExecuted()
{
	SideQuestNpc_CheckModel();
}

/** Map end: no chat, the quest is recorded as failed and the fake clients leave. */
void SideQuest_OnMapEnd()
{
	SideQuest_Finish(-1, "the map ended", true);
	g_hSqTimer = null;
}

void SideQuest_OnPluginEnd()
{
	if (SideQuest_IsActive())
	{
		SideQuestHud_Clear();
	}
	SideQuestNpc_OnPluginEnd();
	TitanSpots_Cleanup();
}

void SideQuest_OnClientDisconnect(int client)
{
	g_bSqContributor[client] = false;
	g_bSqCritGiven[client] = false;
	g_bSqBot[client] = false;
}

/** The team that owns the next side quest: the only team in one-team modes, else RED and BLU by turns. */
static int SideQuest_NextTeam()
{
	int single = QL_SingleTeam();
	if (single != -1)
	{
		return single;
	}
	if (g_iSqLastTeam == view_as<int>(TFTeam_Red))
	{
		return view_as<int>(TFTeam_Blue);
	}
	if (g_iSqLastTeam == view_as<int>(TFTeam_Blue))
	{
		return view_as<int>(TFTeam_Red);
	}
	return GetRandomInt(0, 1) == 0 ? view_as<int>(TFTeam_Red) : view_as<int>(TFTeam_Blue);
}

/** Starts `kind` for `team`. False and `why` when it cannot run here now. */
bool SideQuest_Begin(int kind, int team, char[] why, int maxlen)
{
	if (SideQuest_IsActive())
	{
		strcopy(why, maxlen, "a side quest is already running");
		return false;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		g_bSqContributor[client] = false;
	}
	g_iSqTeam = team;
	g_iSqKind = kind;
	g_iSqTargetClass = 0;
	g_bSqBarWarned = false;
	if (!SideQuestKinds_Setup(why, maxlen))
	{
		SideQuestNpc_RemoveAll();
		SideQuestEscort_Reset();
		g_iSqKind = SQ_KIND_NONE;
		LogMessage("Side quest %s skipped for team %d: %s", g_sSqKindIds[kind], team, why);
		return false;
	}
	g_iSqSeconds = SideQuest_KindSeconds(kind);
	g_iSqStartedAt = GetTime();
	g_flSqEndsAt = GetGameTime() + float(g_iSqSeconds);
	FormatEx(g_sSqRunKey, sizeof(g_sSqRunKey), "sq-%d-%04x", g_iSqStartedAt, GetRandomInt(0, 0xFFFF));
	g_iSqLastKind = kind;
	g_iSqLastTeam = team;
	g_flSqNextLabel = 0.0;
	SideQuestApi_Start();
	SideQuestHud_Announce();
	if (g_hSqTimer == null)
	{
		g_hSqTimer = CreateTimer(SQ_TICK, SideQuest_TickTimer, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	LogMessage("Side quest %s started for team %d: %s", g_sSqKindIds[kind], team, g_sSqGoal);
	return true;
}

/**
 * Ends the running side quest: `result` > 0 won, else failed (`why`).
 * `silent` skips the chat (map end). The API gets the end either way.
 */
void SideQuest_Finish(int result, const char[] why, bool silent)
{
	if (!SideQuest_IsActive())
	{
		return;
	}
	bool won = result > 0;
	int contributors[MAXPLAYERS + 1];
	int count = 0;
	for (int client = 1; client <= MaxClients && count < 64; client++)
	{
		if (g_bSqContributor[client] && QL_IsHuman(client) && GetClientTeam(client) == g_iSqTeam)
		{
			contributors[count++] = client;
		}
	}
	if (!silent)
	{
		SideQuestHud_AnnounceEnd(won, why, contributors, count);
	}
	SideQuestApi_Complete(won, contributors, count);
	SideQuestHud_Clear();
	SideQuestCrits_End();
	SideQuestNpc_RemoveAll();
	SideQuestEscort_Reset();
	LogMessage("Side quest %s %s (%d contributors): %s", g_sSqKindIds[g_iSqKind], won ? "won" : "failed", count, why);
	g_iSqKind = SQ_KIND_NONE;
	g_flSqNextDraw = GetGameTime() + g_cvSqInterval.FloatValue;
}

public Action SideQuest_TickTimer(Handle timer)
{
	if (!SideQuest_IsActive())
	{
		g_hSqTimer = null;
		return Plugin_Stop;
	}
	char status[96];
	char why[96];
	bool timeUp = GetGameTime() >= g_flSqEndsAt;
	int result = SideQuestKinds_Tick(timeUp, status, sizeof(status), why, sizeof(why));
	if (result != 0)
	{
		SideQuest_Finish(result, why, false);
		return Plugin_Continue;
	}
	SideQuestHud_Tick(status);
	SideQuestBar_Tick();
	if (GetGameTime() >= g_flSqNextLabel)
	{
		g_flSqNextLabel = GetGameTime() + 2.0;
		SideQuestKinds_Markers();
	}
	return Plugin_Continue;
}

/** May a random draw run now? */
static bool SideQuest_CanDraw()
{
	if (!g_cvSqEnabled.BoolValue || !g_cvSqRandom.BoolValue || SideQuest_IsActive() || Mission_IsActive())
	{
		return false;
	}
	// MvM between waves: only the no upgrades round may start (#1090).
	if (GameRules_GetProp("m_bInWaitingForPlayers") != 0 || (!SideQuestNoUpgrades_CanStart()
		&& (GameRules_GetProp("m_bInSetup") != 0 || GameRules_GetRoundState() != RoundState_RoundRunning)))
	{
		return false;
	}
	if (SideQuest_CountPlaying() < g_cvSqMinPlayers.IntValue)
	{
		return false;
	}
	char blocked[512];
	char path[PLATFORM_MAX_PATH];
	char map[PLATFORM_MAX_PATH];
	g_cvSqBlocked.GetString(blocked, sizeof(blocked));
	GetCurrentMap(path, sizeof(path));
	GetMapDisplayName(path, map, sizeof(map));
	return !SideQuest_IsBlocked(blocked, g_sServerType, map);
}

/** A random kind of `allowed` (one bit a kind) for `team`, tried until one can start. */
static bool SideQuest_BeginRandom(int allowed, int team, char[] why, int maxlen)
{
	if (SideQuest_IsActive())
	{
		strcopy(why, maxlen, "a side quest is already running");
		return false;
	}
	g_iSqTeam = team;
	int feasible = SideQuestKinds_Feasible() & allowed;
	if (SideQuestNoUpgrades_CanStart())
	{
		feasible &= 1 << SQ_KIND_NOUPGRADES; // between waves nothing else starts
	}
	strcopy(why, maxlen, "no side quest kind fits this map and server now");
	for (int tries = 0; tries < SQ_KIND_COUNT; tries++)
	{
		int kind = SideQuest_PickKind(feasible, g_iSqLastKind, GetRandomInt(0, 99));
		if (kind == SQ_KIND_NONE)
		{
			return false;
		}
		if (SideQuest_Begin(kind, team, why, maxlen))
		{
			return true;
		}
		feasible &= ~(1 << kind);
	}
	return false;
}

public Action SideQuest_DrawTimer(Handle timer)
{
	float now = GetGameTime();
	if (g_flSqNextDraw == 0.0)
	{
		g_flSqNextDraw = now + g_cvSqInterval.FloatValue;
	}
	if (now < g_flSqNextDraw || !SideQuest_CanDraw())
	{
		return Plugin_Continue;
	}
	g_flSqNextDraw = now + g_cvSqInterval.FloatValue;
	if (!SideQuest_ChanceHits(g_cvSqChance.IntValue, GetRandomInt(0, 99)))
	{
		return Plugin_Continue;
	}
	char kinds[96];
	char why[96];
	g_cvSqKinds.GetString(kinds, sizeof(kinds));
	if (!SideQuest_BeginRandom(SideQuest_ParseKinds(kinds), SideQuest_NextTeam(), why, sizeof(why)))
	{
		LogMessage("Side quest draw skipped: %s", why);
	}
	return Plugin_Continue;
}

public void SideQuest_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iSqKind != SQ_KIND_DESTROY && g_iSqKind != SQ_KIND_CRITS)
	{
		return;
	}
	SideQuestKinds_OnDeath(GetClientOfUserId(event.GetInt("userid")), GetClientOfUserId(event.GetInt("attacker")),
		GetClientOfUserId(event.GetInt("assister")), event.GetInt("death_flags"));
}

public void SideQuest_OnRoundEnd(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iSqKind == SQ_KIND_NOUPGRADES)
	{
		bool won = StrEqual(name, "teamplay_round_win") && event.GetInt("team") == g_iSqTeam;
		SideQuest_Finish(won ? 1 : -1, won ? "the wave was won" : "the wave was lost", false);
		return;
	}
	SideQuest_Finish(-1, "the round ended", false);
}

public Action Command_SideQuest(int client, int args)
{
	if (!g_cvSqEnabled.BoolValue)
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Side quests are off on this server (titan_sidequests 0).");
		return Plugin_Handled;
	}
	char arg[16];
	GetCmdArg(1, arg, sizeof(arg));
	if (args < 1)
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Usage: sm_sidequest <escort|protect|defend|destroy|capture|extract|line|crits|noupgrades|random|stop> [red|blue]");
		if (SideQuest_IsActive())
		{
			ReplyToCommand(client, TITAN_TAG_PLAIN ... "Running: %s for team %d, %d s left. Kinds possible now: %d (bits).", g_sSqKindIds[g_iSqKind], g_iSqTeam, SideQuest_Left(), SideQuestKinds_Feasible());
		}
		return Plugin_Handled;
	}
	if (StrEqual(arg, "stop", false))
	{
		if (!SideQuest_IsActive())
		{
			ReplyToCommand(client, TITAN_TAG_PLAIN ... "No side quest is running.");
			return Plugin_Handled;
		}
		SideQuest_Finish(-1, "stopped by staff", false);
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Side quest stopped.");
		return Plugin_Handled;
	}
	if (SideQuest_IsActive())
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "A side quest is already running (sm_sidequest stop ends it).");
		return Plugin_Handled;
	}
	int kind = SideQuest_KindFromId(arg);
	bool pickRandom = StrEqual(arg, "random", false);
	if (kind == SQ_KIND_NONE && !pickRandom)
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "Unknown kind \"%s\". Kinds: escort, protect, defend, destroy, capture, extract, line, crits, noupgrades, random.", arg);
		return Plugin_Handled;
	}
	int team = SideQuest_NextTeam();
	char side[8];
	GetCmdArg(2, side, sizeof(side));
	if (QL_SingleTeam() == -1 && StrEqual(side, "red", false))
	{
		team = view_as<int>(TFTeam_Red);
	}
	else if (QL_SingleTeam() == -1 && StrEqual(side, "blue", false))
	{
		team = view_as<int>(TFTeam_Blue);
	}
	char why[96];
	bool started = pickRandom
		? SideQuest_BeginRandom((1 << SQ_KIND_COUNT) - 1, team, why, sizeof(why))
		: SideQuest_Begin(kind, team, why, sizeof(why));
	if (!started)
	{
		ReplyToCommand(client, TITAN_TAG_PLAIN ... "The side quest did not start: %s.", why);
		return Plugin_Handled;
	}
	ReplyToCommand(client, TITAN_TAG_PLAIN ... "Started \"%s\" for team %d: %s.", g_sSqKindIds[g_iSqKind], g_iSqTeam, g_sSqGoal);
	return Plugin_Handled;
}
