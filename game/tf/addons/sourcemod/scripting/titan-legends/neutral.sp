// titan-legends: the neutral legend of a normal server (#862). No robots fight
// there, so the plugin brings its own: every titan_legends_normal_interval
// seconds (shorter with more humans, scale.sp) with at least
// titan_legends_normal_min_humans humans in a team, one at a time, it adds a
// TFBot (tf_bot_add, on the team with fewer players) and promotes it to an
// awake legend (Spawn_Promote) near a control point, flag or cart, away from
// the spawns. Only on maps with a nav mesh, in CTF, CP, KOTH and payload
// rounds that are running, and in no titan-modes mode but those of
// titan_legends_normal_modes.
//
// Neutral, server side only (no client files, no cheats):
// - Both teams hurt it: while it is out the server turns mp_friendlyfire on
//   (quietly) and blocks every hit between two players or buildings of the
//   same team that does not involve the legend (Legends_NeutralBlocks), so
//   bullets, melee, projectiles, flames, afterburn, bleed and sentries of both
//   teams land on it and nothing else changes. Friendly fire goes back to
//   what it was when the legend leaves.
// - It hunts both teams: each second it takes the side opposite the nearest
//   player it can see (Legends_NeutralSide: at most every 4 s; seeing nobody,
//   it changes sides every 20 s). The side is its team number only (no team
//   change event, no respawn), so its own sentries go with it.
// - A fatal hit from the legend's side of the moment moves it across first,
//   so TF2 credits a normal kill and the assists; fight.sp scores both teams.
// - It cannot capture, carry or return the intelligence, block a capture,
//   resupply or be healed (attributes in spawn.sp); its side never wins by it.
// - It does not camp: standing still for 20 s, or 10 s near a spawn point, it
//   moves to another objective. It leaves at the round end, at a map change
//   and when the plugin unloads; its bot is kicked and the bot quota put back.

#define NEUTRAL_BOT_NAME        "TitanLegend"
#define NEUTRAL_CHECK_SECONDS   15.0
#define NEUTRAL_SIDE_MIN_GAP    4.0
#define NEUTRAL_SIDE_MAX        20.0
#define NEUTRAL_SIGHT_RANGE     3000.0
#define NEUTRAL_STILL_UNITS     48.0
#define NEUTRAL_STILL_TICKS     20
#define NEUTRAL_CAMP_UNITS      768.0
#define NEUTRAL_CAMP_TICKS      10
#define NEUTRAL_ADD_TIMEOUT     20.0

static ConVar s_cvNeutralInterval;
static ConVar s_cvNeutralMinHumans;
static ConVar s_cvNeutralModes;

/** Spots tried around an objective (x, y), the objective first. */
static const float s_fNeutralOffsets[][] =
{
	{ 0.0, 0.0 }, { 192.0, 0.0 }, { -192.0, 0.0 }, { 0.0, 192.0 }, { 0.0, -192.0 },
	{ 320.0, 320.0 }, { -320.0, 320.0 }, { 320.0, -320.0 }, { -320.0, -320.0 }
};

/** Entities a neutral legend may not touch: captures, the intelligence, resupply. */
static const char s_sNeutralBlocked[][] =
{
	"trigger_capture_area", "func_capturezone", "item_teamflag", "func_regenerate"
};

/* The bot of the neutral legend: asked for, connected, promoted. */
static bool s_bNeutralAdding;
static float s_fNeutralAddedAt;
static int s_iNeutralBotUserId;
static bool s_bNeutralWantPromote;
static Legend s_NeutralLegend;
static bool s_bNeutralTest;
static bool s_bNeutralHasPoint;
static float s_fNeutralPoint[3];
/** The legend now out is neutral (set at its promotion). */
static bool s_bNeutralActive;
/** GetEngineTime() when the last neutral legend left, or the map started. */
static float s_fNeutralLastGone;
static Handle s_hNeutralTimer;

/* Bot quota and friendly fire as they were before the bot came. */
static bool s_bNeutralQuotaSaved;
static int s_iNeutralQuota;
static char s_sNeutralQuotaMode[16];
static bool s_bNeutralFF;

/* Side and camping, per power tick. */
static float s_fNeutralSideAt;
static float s_fNeutralStillPos[3];
static int s_iNeutralStillTicks;
static int s_iNeutralCampTicks;

void Neutral_Init()
{
	s_cvNeutralInterval = CreateConVar("titan_legends_normal_interval", "900", "Seconds between neutral legends on a normal (non-MvM) server, shorter with more humans (0 = none unless an admin spawns one)", _, true, 0.0);
	s_cvNeutralMinHumans = CreateConVar("titan_legends_normal_min_humans", "6", "Fewest humans on RED and BLU together for a neutral legend to come on a normal server", _, true, 0.0);
	s_cvNeutralModes = CreateConVar("titan_legends_normal_modes", "x1000 class-wars randomizer halloween winter", "titan-modes ids (space separated) where the neutral legend also comes; with no mode it always may");
	HookEvent("player_spawn", Neutral_OnPlayerSpawn);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Neutral_OnClientPutInServer(client);
		}
	}
	char classname[64];
	int count = GetMaxEntities();
	for (int entity = MaxClients + 1; entity < count; entity++)
	{
		if (IsValidEntity(entity) && GetEntityClassname(entity, classname, sizeof(classname)))
		{
			Neutral_OnEntityCreated(entity, classname);
		}
	}
}

/** A neutral legend is out on this server now. */
bool Neutral_IsActive()
{
	return s_bNeutralActive && g_iBoss != 0;
}

/** Seconds between neutral legends for the humans now. */
float Neutral_Interval()
{
	return Scale_Interval(s_cvNeutralInterval.FloatValue);
}

void Neutral_OnMapStart()
{
	s_bNeutralAdding = false;
	s_iNeutralBotUserId = 0;
	s_bNeutralWantPromote = false;
	s_bNeutralActive = false;
	s_fNeutralLastGone = GetEngineTime();
	s_hNeutralTimer = CreateTimer(NEUTRAL_CHECK_SECONDS, Timer_NeutralCheck, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** Map end and plugin end: the bot goes, the quota and friendly fire go back. */
void Neutral_Shutdown()
{
	s_hNeutralTimer = null;
	s_bNeutralActive = false;
	s_bNeutralAdding = false;
	s_bNeutralWantPromote = false;
	Neutral_RestoreFriendlyFire();
	int bot = GetClientOfUserId(s_iNeutralBotUserId);
	s_iNeutralBotUserId = 0;
	if (bot != 0 && IsClientInGame(bot) && IsFakeClient(bot))
	{
		KickClient(bot, "%s", "The legend left");
	}
	Neutral_RestoreQuota();
}

void Neutral_OnClientPutInServer(int client)
{
	SDKHook(client, SDKHook_OnTakeDamage, Neutral_OnTakeDamage);
	if (!s_bNeutralAdding || !IsFakeClient(client))
	{
		return;
	}
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	if (StrContains(name, NEUTRAL_BOT_NAME) == -1)
	{
		return;
	}
	s_bNeutralAdding = false;
	s_iNeutralBotUserId = GetClientUserId(client);
	s_bNeutralWantPromote = true;
	// Pin the bot count with the legend's bot in it, so the quota manager keeps it.
	ConVar quota = FindConVar("tf_bot_quota");
	if (quota != null)
	{
		quota.IntValue = Neutral_CountBots();
	}
}

void Neutral_OnDisconnect(int client)
{
	if (s_iNeutralBotUserId == 0 || GetClientUserId(client) != s_iNeutralBotUserId)
	{
		return;
	}
	s_iNeutralBotUserId = 0;
	s_bNeutralWantPromote = false;
	Neutral_RestoreQuota();
}

void Neutral_OnEntityCreated(int entity, const char[] classname)
{
	if (StrContains(classname, "obj_") == 0)
	{
		SDKHook(entity, SDKHook_OnTakeDamage, Neutral_OnTakeDamage);
		return;
	}
	for (int i = 0; i < sizeof(s_sNeutralBlocked); i++)
	{
		if (StrEqual(classname, s_sNeutralBlocked[i]))
		{
			SDKHook(entity, SDKHook_StartTouch, Neutral_OnBlockedTouch);
			SDKHook(entity, SDKHook_Touch, Neutral_OnBlockedTouch);
			return;
		}
	}
}

public Action Neutral_OnBlockedTouch(int entity, int other)
{
	if (s_bNeutralActive && other != 0 && other == g_iBoss)
	{
		return Plugin_Handled;
	}
	return Plugin_Continue;
}

/**
 * Friendly fire is on only for the legend: a hit between two players or
 * buildings of one team that does not involve the legend is blocked.
 */
public Action Neutral_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	if (!s_bNeutralFF)
	{
		return Plugin_Continue;
	}
	// A hit "by the world" through an owned entity (titan-consumables' nuke spares
	// the launcher's team only while friendly fire is off) counts as its owner's.
	int by = attacker;
	if ((by < 1 || by > MaxClients) && inflictor > MaxClients && IsValidEntity(inflictor)
		&& HasEntProp(inflictor, Prop_Send, "m_hOwnerEntity"))
	{
		by = GetEntPropEnt(inflictor, Prop_Send, "m_hOwnerEntity");
	}
	if (by < 1 || by > MaxClients || !IsClientInGame(by))
	{
		return Plugin_Continue;
	}
	bool legend = g_iBoss != 0 && (by == g_iBoss || victim == g_iBoss);
	int victimTeam = GetEntProp(victim, Prop_Send, "m_iTeamNum");
	if (Legends_NeutralBlocks(GetClientTeam(by), victimTeam, legend, by == victim))
	{
		damage = 0.0;
		return Plugin_Handled;
	}
	return Plugin_Continue;
}

/* ------------------------------- the cadence ------------------------------- */

public Action Timer_NeutralCheck(Handle timer)
{
	if (timer != s_hNeutralTimer)
	{
		return Plugin_Stop;
	}
	Neutral_Check();
	return Plugin_Continue;
}

static void Neutral_Check()
{
	float now = GetEngineTime();
	if (s_bNeutralAdding && now - s_fNeutralAddedAt > NEUTRAL_ADD_TIMEOUT)
	{
		LogMessage("Neutral legend: the bot did not join within %.0f s (bot quota or slots?)", NEUTRAL_ADD_TIMEOUT);
		s_bNeutralAdding = false;
		Neutral_RestoreQuota();
	}
	if (s_bNeutralWantPromote && g_iBoss == 0 && now - s_fNeutralAddedAt > NEUTRAL_ADD_TIMEOUT * 2.0)
	{
		// Joined but never spawned (a full team, a stuck spawn): give up on it.
		Neutral_KickBot();
	}
	if (g_bRobotServer || g_iBoss != 0 || s_bNeutralAdding || s_iNeutralBotUserId != 0 || !g_bAttrib)
	{
		return;
	}
	if (!Legends_NormalDue(now - s_fNeutralLastGone, Neutral_Interval(), Legends_CountHumans(), s_cvNeutralMinHumans.IntValue, false))
	{
		return;
	}
	char reason[96];
	if (!Neutral_MapAllows(reason, sizeof(reason)))
	{
		return;
	}
	Legend legend;
	if (!Poll_Pick(legend))
	{
		return;
	}
	if (!Neutral_Start(legend, false, NULL_VECTOR, false, reason, sizeof(reason)))
	{
		LogMessage("Neutral legend not started: %s", reason);
	}
}

/** This map and round can have a neutral legend: CTF, CP, KOTH or payload, running, a nav mesh, an allowed mode. */
static bool Neutral_MapAllows(char[] reason, int maxlen)
{
	int type = GameRules_GetProp("m_nGameType");
	if (type < 1 || type > 3 || GameRules_GetProp("m_bPlayingMannVsMachine") != 0)
	{
		strcopy(reason, maxlen, "not a CTF, CP, KOTH or payload map");
		return false;
	}
	if (GameRules_GetRoundState() != RoundState_RoundRunning || GameRules_GetProp("m_bInWaitingForPlayers") != 0
		|| GameRules_GetProp("m_bInSetup") != 0)
	{
		strcopy(reason, maxlen, "the round is not running");
		return false;
	}
	if (!Neutral_HasNav())
	{
		strcopy(reason, maxlen, "the map has no nav mesh (bots cannot move)");
		return false;
	}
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
	s_cvNeutralModes.GetString(list, sizeof(list));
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

static int Neutral_CountBots()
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

/**
 * Bring a neutral legend: add its bot (promoted when it spawns). `usePoint`:
 * it appears at `point` (an admin's aim), else near an objective. `test`: its
 * fight is not reported (admin.sp). False with the reason when it cannot.
 */
bool Neutral_Start(const Legend legend, bool test, const float point[3], bool usePoint, char[] reason, int maxlen)
{
	if (g_bRobotServer)
	{
		strcopy(reason, maxlen, "robot servers spawn their legend from the wave");
		return false;
	}
	if (g_iBoss != 0 || s_bNeutralAdding || s_iNeutralBotUserId != 0)
	{
		strcopy(reason, maxlen, "a legend is already coming or out");
		return false;
	}
	char cls[16];
	Legends_BotClassName(legend.classType, cls, sizeof(cls));
	if (cls[0] == '\0')
	{
		strcopy(reason, maxlen, "the legend has no class");
		return false;
	}
	int red = 0, blu = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client))
		{
			continue;
		}
		int side = GetClientTeam(client);
		if (side == 2)
		{
			red++;
		}
		else if (side == 3)
		{
			blu++;
		}
	}
	int team = Legends_NeutralStartTeam(red, blu);

	// A fill or match quota would kick the extra bot: hold the bots as they are while it is out.
	ConVar quota = FindConVar("tf_bot_quota");
	ConVar quotaMode = FindConVar("tf_bot_quota_mode");
	if (quota != null && quotaMode != null && !s_bNeutralQuotaSaved)
	{
		s_bNeutralQuotaSaved = true;
		s_iNeutralQuota = quota.IntValue;
		quotaMode.GetString(s_sNeutralQuotaMode, sizeof(s_sNeutralQuotaMode));
		if (!StrEqual(s_sNeutralQuotaMode, "normal", false))
		{
			quotaMode.SetString("normal");
			quota.IntValue = Neutral_CountBots();
		}
	}

	s_NeutralLegend = legend;
	s_bNeutralTest = test;
	s_bNeutralHasPoint = usePoint;
	if (usePoint)
	{
		s_fNeutralPoint[0] = point[0];
		s_fNeutralPoint[1] = point[1];
		s_fNeutralPoint[2] = point[2];
	}
	s_bNeutralAdding = true;
	s_fNeutralAddedAt = GetEngineTime();
	ServerCommand("tf_bot_add 1 %s %s expert %s", cls, team == 3 ? "blue" : "red", NEUTRAL_BOT_NAME);
	return true;
}

public void Neutral_OnPlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	if (!s_bNeutralWantPromote || userid != s_iNeutralBotUserId || g_iBoss != 0)
	{
		return;
	}
	CreateTimer(0.2, Timer_NeutralPromote, userid, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_NeutralPromote(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !s_bNeutralWantPromote || userid != s_iNeutralBotUserId || g_iBoss != 0)
	{
		return Plugin_Stop;
	}
	if (!IsPlayerAlive(client) || !g_bAttrib)
	{
		return Plugin_Stop;
	}
	s_bNeutralWantPromote = false;
	float spot[3];
	if (s_bNeutralHasPoint)
	{
		TeleportEntity(client, s_fNeutralPoint, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	}
	else if (Neutral_FindSpot(client, spot))
	{
		TeleportEntity(client, spot, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	}
	Spawn_Promote(client, s_NeutralLegend);
	if (s_bNeutralTest)
	{
		Admin_MarkTest(GetClientUserId(client));
	}
	return Plugin_Stop;
}

/** Spawn_Promote: the legend is the neutral one on a normal server. */
void Neutral_OnPromoted(int client)
{
	if (g_bRobotServer)
	{
		return;
	}
	s_bNeutralActive = true;
	s_fNeutralSideAt = GetEngineTime();
	GetClientAbsOrigin(client, s_fNeutralStillPos);
	s_iNeutralStillTicks = 0;
	s_iNeutralCampTicks = 0;
	Neutral_ForceFriendlyFire();
}

/** Spawn_Clear: a neutral legend left (killed, despawned, round end); its bot goes. */
void Neutral_OnCleared(int client)
{
	if (!s_bNeutralActive)
	{
		return;
	}
	s_bNeutralActive = false;
	s_fNeutralLastGone = GetEngineTime();
	Neutral_RestoreFriendlyFire();
	if (s_iNeutralBotUserId != 0)
	{
		// After the death event and the weapon drop have run.
		CreateTimer(1.0, Timer_NeutralKick, s_iNeutralBotUserId, TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_NeutralKick(Handle timer, int userid)
{
	if (userid == s_iNeutralBotUserId && g_iBoss == 0)
	{
		Neutral_KickBot();
	}
	return Plugin_Stop;
}

static void Neutral_KickBot()
{
	s_bNeutralWantPromote = false;
	int bot = GetClientOfUserId(s_iNeutralBotUserId);
	if (bot != 0 && IsClientInGame(bot) && IsFakeClient(bot))
	{
		KickClient(bot, "%s", "The legend left");
		return; // Neutral_OnDisconnect puts the quota back
	}
	s_iNeutralBotUserId = 0;
	Neutral_RestoreQuota();
}

static void Neutral_RestoreQuota()
{
	if (!s_bNeutralQuotaSaved)
	{
		return;
	}
	s_bNeutralQuotaSaved = false;
	ConVar quotaMode = FindConVar("tf_bot_quota_mode");
	if (quotaMode != null)
	{
		quotaMode.SetString(s_sNeutralQuotaMode);
	}
	ConVar quota = FindConVar("tf_bot_quota");
	if (quota != null)
	{
		quota.IntValue = s_iNeutralQuota;
	}
}

/** Friendly fire on, without the chat notice, unless it already was. */
static void Neutral_ForceFriendlyFire()
{
	ConVar ff = FindConVar("mp_friendlyfire");
	if (ff == null || ff.BoolValue || s_bNeutralFF)
	{
		return;
	}
	s_bNeutralFF = true;
	Neutral_SetQuietly(ff, true);
}

static void Neutral_RestoreFriendlyFire()
{
	if (!s_bNeutralFF)
	{
		return;
	}
	s_bNeutralFF = false;
	ConVar ff = FindConVar("mp_friendlyfire");
	if (ff != null)
	{
		Neutral_SetQuietly(ff, false);
	}
}

static void Neutral_SetQuietly(ConVar cv, bool value)
{
	int flags = cv.Flags;
	cv.Flags = flags & ~FCVAR_NOTIFY;
	cv.BoolValue = value;
	cv.Flags = flags;
}

/* ------------------------------ in the fight ------------------------------- */

/** fight.sp: the hit that kills it comes from its side of the moment: it crosses first, so the kill counts. */
void Neutral_OnFatalHit(int legend, int attacker)
{
	if (!Neutral_IsActive() || legend != g_iBoss)
	{
		return;
	}
	int team = GetClientTeam(attacker);
	if (team >= 2 && team == GetClientTeam(legend))
	{
		Neutral_SetSide(legend, Legends_OtherTeam(team));
	}
}

/** The legend's side: its team number only (no team change, no respawn), and its sentries with it. */
static void Neutral_SetSide(int client, int team)
{
	SetEntProp(client, Prop_Send, "m_iTeamNum", team);
	Powers_SetSentryTeam(team);
	s_fNeutralSideAt = GetEngineTime();
}

/** Each power tick: pick the side to fight, and never stand still or camp a spawn. */
void Neutral_Tick(int client)
{
	if (!Neutral_IsActive() || client != g_iBoss)
	{
		return;
	}
	int team = GetClientTeam(client);
	int side = Legends_NeutralSide(team, Neutral_NearestTeamSeen(client), GetEngineTime() - s_fNeutralSideAt,
		NEUTRAL_SIDE_MIN_GAP, NEUTRAL_SIDE_MAX);
	if (side != team)
	{
		Neutral_SetSide(client, side);
	}

	float pos[3];
	GetClientAbsOrigin(client, pos);
	if (GetVectorDistance(pos, s_fNeutralStillPos) > NEUTRAL_STILL_UNITS)
	{
		s_fNeutralStillPos = pos;
		s_iNeutralStillTicks = 0;
	}
	else
	{
		s_iNeutralStillTicks++;
	}
	s_iNeutralCampTicks = Neutral_NearSpawn(pos) ? s_iNeutralCampTicks + 1 : 0;
	if (s_iNeutralStillTicks >= NEUTRAL_STILL_TICKS || s_iNeutralCampTicks >= NEUTRAL_CAMP_TICKS)
	{
		s_iNeutralStillTicks = 0;
		s_iNeutralCampTicks = 0;
		float spot[3];
		if (Neutral_FindSpot(client, spot))
		{
			TeleportEntity(client, spot, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
			s_fNeutralStillPos = spot;
		}
	}
}

public bool Neutral_TraceWorld(int entity, int contentsMask, any data)
{
	return entity == 0 || entity > MaxClients;
}

public bool Neutral_TraceNotSelf(int entity, int contentsMask, any data)
{
	return entity != data;
}

/** Team of the nearest living player in a team the legend can see, 0 when none. */
static int Neutral_NearestTeamSeen(int client)
{
	float eyes[3], target[3];
	GetClientEyePosition(client, eyes);
	int bestTeam = 0;
	float best = NEUTRAL_SIGHT_RANGE;
	for (int other = 1; other <= MaxClients; other++)
	{
		if (other == client || !IsClientInGame(other) || !IsPlayerAlive(other))
		{
			continue;
		}
		int team = GetClientTeam(other);
		if (team < 2)
		{
			continue;
		}
		GetClientEyePosition(other, target);
		float distance = GetVectorDistance(eyes, target);
		if (distance >= best)
		{
			continue;
		}
		TR_TraceRayFilter(eyes, target, MASK_VISIBLE, RayType_EndPoint, Neutral_TraceWorld, client);
		if (TR_DidHit())
		{
			continue;
		}
		best = distance;
		bestTeam = team;
	}
	return bestTeam;
}

static bool Neutral_NearSpawn(const float pos[3])
{
	float spawn[3];
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "info_player_teamspawn")) != -1)
	{
		GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", spawn);
		if (GetVectorDistance(pos, spawn) < NEUTRAL_CAMP_UNITS)
		{
			return true;
		}
	}
	return false;
}

/** A place for the legend near a random objective (control point, flag, cart) with room for a giant and away from the spawns. */
static bool Neutral_FindSpot(int client, float out[3])
{
	int candidates[64];
	int count = Neutral_AddCandidates("team_control_point", candidates, 0);
	count = Neutral_AddCandidates("item_teamflag", candidates, count);
	count = Neutral_AddCandidates("mapobj_cart_dispenser", candidates, count);
	if (count == 0)
	{
		return false;
	}
	int first = GetURandomInt() % count;
	for (int n = 0; n < count; n++)
	{
		float base[3];
		GetEntPropVector(candidates[(first + n) % count], Prop_Data, "m_vecAbsOrigin", base);
		for (int k = 0; k < sizeof(s_fNeutralOffsets); k++)
		{
			float at[3];
			at[0] = base[0] + s_fNeutralOffsets[k][0];
			at[1] = base[1] + s_fNeutralOffsets[k][1];
			at[2] = base[2];
			if (Neutral_SpotFits(client, at, out))
			{
				return true;
			}
		}
	}
	return false;
}

static int Neutral_AddCandidates(const char[] classname, int[] candidates, int count)
{
	int entity = -1;
	while (count < 64 && (entity = FindEntityByClassname(entity, classname)) != -1)
	{
		candidates[count++] = entity;
	}
	return count;
}

static bool Neutral_SpotFits(int client, const float at[3], float out[3])
{
	float start[3], end[3];
	start[0] = at[0];
	start[1] = at[1];
	start[2] = at[2] + 64.0;
	end[0] = at[0];
	end[1] = at[1];
	end[2] = at[2] - 512.0;
	TR_TraceRayFilter(start, end, MASK_PLAYERSOLID, RayType_EndPoint, Neutral_TraceWorld, client);
	if (!TR_DidHit() || TR_StartSolid())
	{
		return false;
	}
	float ground[3];
	TR_GetEndPosition(ground);
	ground[2] += 8.0;
	float mins[3], maxs[3];
	mins[0] = -24.0 * LEGENDS_GIANT_SCALE;
	mins[1] = -24.0 * LEGENDS_GIANT_SCALE;
	maxs[0] = 24.0 * LEGENDS_GIANT_SCALE;
	maxs[1] = 24.0 * LEGENDS_GIANT_SCALE;
	maxs[2] = 82.0 * LEGENDS_GIANT_SCALE;
	TR_TraceHullFilter(ground, ground, mins, maxs, MASK_PLAYERSOLID, Neutral_TraceNotSelf, client);
	if (TR_DidHit() || Neutral_NearSpawn(ground))
	{
		return false;
	}
	out[0] = ground[0];
	out[1] = ground[1];
	out[2] = ground[2];
	return true;
}
