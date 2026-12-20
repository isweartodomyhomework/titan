// titan-legends: how the neutral legend of a normal server fights (#862):
// who may hurt whom while it is out (friendly fire on for the legend only),
// what it may not touch, and each power tick its side and its moves.
// neutral.sp brings it, times it and takes it away.

#define NEUTRAL_SIDE_MIN_GAP    4.0
#define NEUTRAL_SIDE_MAX        20.0
#define NEUTRAL_SIGHT_RANGE     3000.0
#define NEUTRAL_STILL_UNITS     48.0
#define NEUTRAL_STILL_TICKS     20
#define NEUTRAL_CAMP_UNITS      768.0
#define NEUTRAL_CAMP_TICKS      10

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

/* Friendly fire was off and the legend turned it on. */
static bool s_bNeutralFF;

/* Side and camping, per power tick. */
static bool s_bNeutralSwitching;
static float s_fNeutralSideAt;
static float s_fNeutralStillPos[3];
static int s_iNeutralStillTicks;
static int s_iNeutralCampTicks;

/** Neutral_OnPromoted: side and camping counters start fresh. */
void Neutral_ResetMoves(int client)
{
	s_fNeutralSideAt = GetEngineTime();
	GetClientAbsOrigin(client, s_fNeutralStillPos);
	s_iNeutralStillTicks = 0;
	s_iNeutralCampTicks = 0;
}

/* --------------------------- who hurts whom ---------------------------- */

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
	if (Neutral_IsActive() && other != 0 && other == g_iBoss)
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

/** Friendly fire on, without the chat notice, unless it already was. */
void Neutral_ForceFriendlyFire()
{
	ConVar ff = FindConVar("mp_friendlyfire");
	if (ff == null || ff.BoolValue || s_bNeutralFF)
	{
		return;
	}
	s_bNeutralFF = true;
	Neutral_SetQuietly(ff, true);
}

void Neutral_RestoreFriendlyFire()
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

/* ------------------------- its side and its moves ------------------------- */

/**
 * The legend's side, and its sentries with it: a real team change (#1079).
 * Writing m_iTeamNum alone left the bot in its old team's player list; when it
 * left the server the engine removed it from the other team, so the old team
 * kept a dead entry until the map changed and every game client on that team
 * crashed. ChangeClientTeam moves it between the team lists. The life state
 * is "dead" for that moment only, so TF2 does not kill it for switching (the
 * same way boss-mode plugins move a live boss), and the switch is silent.
 */
static void Neutral_SetSide(int client, int team)
{
	if (team < 2 || GetClientTeam(client) == team || !IsPlayerAlive(client))
	{
		return;
	}
	s_bNeutralSwitching = true;
	int life = GetEntProp(client, Prop_Send, "m_lifeState");
	SetEntProp(client, Prop_Send, "m_lifeState", 2);
	ChangeClientTeam(client, team);
	SetEntProp(client, Prop_Send, "m_lifeState", life);
	s_bNeutralSwitching = false;
	Powers_SetSentryTeam(team);
	s_fNeutralSideAt = GetEngineTime();
}

/** Its side switches stay out of chat and the kill feed. */
public Action Neutral_OnPlayerTeamPre(Event event, const char[] name, bool dontBroadcast)
{
	if (s_bNeutralSwitching || (g_iBoss != 0 && event.GetInt("userid") == g_iBossUserId && Neutral_IsActive()))
	{
		event.BroadcastDisabled = true;
		event.SetBool("silent", true);
	}
	return Plugin_Continue;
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
bool Neutral_FindSpot(int client, float out[3])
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
