// titan-legends: admin commands (root only), logged to the admin log.
// - sm_spawnlegend [legendId|numeral|name] [health] [size] [test]: health and
//   size (model scale) change only that spawn (spawn-options.sp, #1081).
//   Spawn the awake legend (or
//   the one named) where the admin aims. On robot servers (MvM, Attack on
//   Teufort) the nearest living robot of the robots' side becomes the legend;
//   on a normal server a bot joins and becomes the neutral legend (neutral.sp),
//   whatever the cadence, the humans or the map. Damage from a forced spawn
//   counts toward the shared pool like any other while the event is live (the
//   legend is awake in the poll); with `test` nothing is reported to the API
//   (no counters, no kill, no wave lost, no loot), so admins can try a legend
//   without touching the real pool.
// - sm_despawnlegend: remove the legend robot on this server (no kill reported).
// - sm_legends: the roster of the last poll, with each legend's pool health.
// The spawn path (Legends_SpawnAt) is shared with the Legend Eggs (egg.sp,
// #1075): an egg legend comes the same way, with its own origin.

/** Userid of the legend robot whose origin is not the pool (0 = none); cleared by Spawn_Clear and by a wave promote. */
static int s_iMarkUserId;
/** LEGENDS_ORIGIN_* of the robot s_iMarkUserId. */
static int s_iMarkOrigin;

/** Where the legend on this server came from (LEGENDS_ORIGIN_*, egg-pure.sp). */
int Legends_BossOrigin()
{
	return Legends_MarkedOrigin(g_iBoss != 0 ? g_iBossUserId : 0, s_iMarkUserId, s_iMarkOrigin);
}

/** The legend robot on this server drops robot loot (not a test spawn). */
bool Legends_DropsLoot()
{
	return Legends_OriginReportsLoot(Legends_BossOrigin());
}

/** The legend robot on this server hatched from a Legend Egg: robot loot only. */
bool Legends_IsEggBoss()
{
	return Legends_BossOrigin() == LEGENDS_ORIGIN_EGG;
}

/** The fight of the legend on this server hits the shared pool (counters, kill, wave lost). */
bool Legends_ReportsPool()
{
	return Legends_OriginReportsPool(Legends_BossOrigin());
}

/** The legend with this userid came from `origin` (every promote; Spawn_Clear clears it with 0, pool). */
void Admin_MarkOrigin(int userid, int origin)
{
	s_iMarkUserId = Legends_MarkUserId(userid, origin);
	s_iMarkOrigin = origin;
}

void Admin_Register()
{
	RegAdminCmd("sm_spawnlegend", Command_SpawnLegend, ADMFLAG_ROOT, "sm_spawnlegend [legend id, numeral or name] [health] [size] [test]: spawn the awake legend where you aim; health and size (model scale 0.5 to 3.0) change only this spawn, the pool loses the usual robot health (0 or - keeps the default; test: not reported to the pool)");
	RegAdminCmd("sm_despawnlegend", Command_DespawnLegend, ADMFLAG_ROOT, "Remove the legend robot on this server");
	RegAdminCmd("sm_legends", Command_Legends, ADMFLAG_ROOT, "List the legends: pool health and who is awake");
}

/** Index in the poll of the legend an admin named (id, numeral or part of the name); -1 when none. */
static int Admin_Find(const char[] query)
{
	for (int i = 0; i < g_iLegendCount; i++)
	{
		if (StrEqual(query, g_Legends[i].id, false) || StrEqual(query, g_Legends[i].numeral, false))
		{
			return i;
		}
	}
	for (int i = 0; i < g_iLegendCount; i++)
	{
		if (StrContains(g_Legends[i].name, query, false) != -1)
		{
			return i;
		}
	}
	return -1;
}

public bool Admin_TraceFilter(int entity, int contentsMask, any data)
{
	return entity == 0 || entity > MaxClients;
}

/** Where the player aims (the world or a prop), false when the trace hits nothing or the sky. */
static bool Admin_AimPoint(int client, float point[3])
{
	float eyes[3], angles[3];
	GetClientEyePosition(client, eyes);
	GetClientEyeAngles(client, angles);
	TR_TraceRayFilter(eyes, angles, MASK_SOLID, RayType_Infinite, Admin_TraceFilter, client);
	if (!TR_DidHit() || (TR_GetSurfaceFlags() & SURF_SKY))
	{
		return false;
	}
	TR_GetEndPosition(point);
	point[2] += 8.0;
	return true;
}

/** A giant legend fits at `point` (its hull hits no wall, prop or ceiling). */
static bool Admin_Fits(const float point[3])
{
	float mins[3], maxs[3];
	mins[0] = -24.0 * LEGENDS_GIANT_SCALE;
	mins[1] = mins[0];
	mins[2] = 0.0;
	maxs[0] = 24.0 * LEGENDS_GIANT_SCALE;
	maxs[1] = maxs[0];
	maxs[2] = 82.0 * LEGENDS_GIANT_SCALE;
	TR_TraceHullFilter(point, point, mins, maxs, MASK_PLAYERSOLID, Admin_TraceFilter, 0);
	return !TR_DidHit();
}

/**
 * Room for a giant at the aim point: the point itself, else up to four steps
 * of 24 units back toward the player (aiming at a wall's foot). The point is
 * moved to the spot that fits.
 */
static bool Admin_FindRoom(int client, float point[3])
{
	float eyes[3], back[3];
	GetClientEyePosition(client, eyes);
	back[0] = eyes[0] - point[0];
	back[1] = eyes[1] - point[1];
	back[2] = 0.0;
	float length = GetVectorLength(back);
	if (length > 0.0)
	{
		ScaleVector(back, 24.0 / length);
	}
	for (int step = 0; step <= 4; step++)
	{
		if (Admin_Fits(point))
		{
			return true;
		}
		if (length <= 24.0 * float(step + 1))
		{
			return false;
		}
		AddVectors(point, back, point);
	}
	return false;
}

/** The living robot of the robots' side nearest to a point that may be promoted (not a sentry buster); 0 when none. */
static int Admin_NearestRobot(const float point[3])
{
	int best = 0;
	float bestDist = 0.0;
	int robotTeam = Legends_RobotTeam();
	char text[PLATFORM_MAX_PATH];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || !IsPlayerAlive(client)
			|| GetClientTeam(client) != robotTeam)
		{
			continue;
		}
		GetClientModel(client, text, sizeof(text));
		bool buster = StrContains(text, "buster", false) != -1;
		GetClientName(client, text, sizeof(text));
		if (buster || StrContains(text, "buster", false) != -1)
		{
			continue;
		}
		float origin[3];
		GetClientAbsOrigin(client, origin);
		float dist = GetVectorDistance(origin, point);
		if (best == 0 || dist < bestDist)
		{
			best = client;
			bestDist = dist;
		}
	}
	return best;
}

/**
 * The spawn path of sm_spawnlegend and the Legend Eggs: `legend` comes where
 * `client` aims. Robot servers: the living robot of the robots' side nearest
 * the aim point becomes it there (none: NoWave). Normal server: a bot joins
 * and becomes the neutral legend there (neutral.sp). `origin`: what the fight
 * reports (LEGENDS_ORIGIN_*). An egg also needs a running wave on a robot
 * server, room for a giant at the point and, on a normal server, a map its
 * bot can walk (BadPlace). `dryRun`: check only, nothing spawns. Ok, or why
 * not with `reason` for the player.
 */
TitanLegendsEgg Legends_SpawnAt(int client, const Legend legend, int origin, bool dryRun, char[] reason, int maxlen)
{
	bool egg = origin == LEGENDS_ORIGIN_EGG;
	float point[3];
	if (!Admin_AimPoint(client, point))
	{
		strcopy(reason, maxlen, "aim at the ground where the legend should appear");
		return TitanLegendsEgg_BadPlace;
	}
	if (!g_bRobotServer)
	{
		if (egg && !Neutral_PlaceAllows(reason, maxlen))
		{
			return TitanLegendsEgg_BadPlace;
		}
		if (egg && !Admin_FindRoom(client, point))
		{
			strcopy(reason, maxlen, "there is no room for a giant where you aim");
			return TitanLegendsEgg_BadPlace;
		}
		if (dryRun)
		{
			return TitanLegendsEgg_Ok;
		}
		if (!Neutral_Start(legend, origin, point, true, reason, maxlen))
		{
			return Neutral_IsComing() || g_iBoss != 0 ? TitanLegendsEgg_AlreadyAlive : TitanLegendsEgg_UnknownLegend;
		}
		return TitanLegendsEgg_Ok;
	}

	if (egg && !g_bWindowOpen)
	{
		strcopy(reason, maxlen, "a legend egg hatches during a wave: start the wave first");
		return TitanLegendsEgg_NoWave;
	}
	if (egg && !Admin_FindRoom(client, point))
	{
		strcopy(reason, maxlen, "there is no room for a giant where you aim");
		return TitanLegendsEgg_BadPlace;
	}
	int robot = Admin_NearestRobot(point);
	if (robot == 0)
	{
		strcopy(reason, maxlen, "no living robot of the robots' side to turn into a legend: start a wave first");
		return TitanLegendsEgg_NoWave;
	}
	if (dryRun)
	{
		return TitanLegendsEgg_Ok;
	}
	TeleportEntity(robot, point, NULL_VECTOR, view_as<float>({0.0, 0.0, 0.0}));
	Spawn_Promote(robot, legend);
	Admin_MarkOrigin(g_iBossUserId, origin);
	return TitanLegendsEgg_Ok;
}

public Action Command_SpawnLegend(int client, int args)
{
	if (client == 0)
	{
		ReplyToCommand(client, "[Legends] Use sm_spawnlegend in game: it spawns where you aim.");
		return Plugin_Handled;
	}
	if (!g_bAttrib)
	{
		ReplyToCommand(client, "[Legends] tf2attributes is not loaded: a legend cannot be built.");
		return Plugin_Handled;
	}
	if (g_iBoss != 0)
	{
		ReplyToCommand(client, "[Legends] A legend is already on this server. Use sm_despawnlegend first.");
		return Plugin_Handled;
	}
	if (!Poll_IsLive())
	{
		ReplyToCommand(client, "[Legends] No legend is awake in the last poll (event off or the API did not answer): nothing to spawn.");
		return Plugin_Handled;
	}

	bool test = false;
	char query[96];
	query[0] = '\0';
	// Numbers after the legend: [health] [size] (#1081); 0 or "-" keeps the default.
	int health = 0, numbers = 0;
	float scale = 0.0;
	for (int i = 1; i <= args; i++)
	{
		char arg[96];
		GetCmdArg(i, arg, sizeof(arg));
		if (StrEqual(arg, "test", false))
		{
			test = true;
		}
		else if (SpawnOpts_IsNumber(arg) && numbers < 2)
		{
			if (numbers == 0)
			{
				health = SpawnOpts_ParseHealth(arg);
			}
			else
			{
				scale = SpawnOpts_ParseScale(arg);
			}
			if (health < 0 || scale < 0.0)
			{
				ReplyToCommand(client, "[Legends] %s must be %s (0 or - for the default).", numbers == 0 ? "Health" : "Size",
					numbers == 0 ? "a whole number up to 200000" : "a model scale from 0.5 to 3.0");
				return Plugin_Handled;
			}
			numbers++;
		}
		else
		{
			strcopy(query, sizeof(query), arg);
		}
	}

	Legend legend;
	if (query[0] != '\0')
	{
		int index = Admin_Find(query);
		if (index == -1)
		{
			ReplyToCommand(client, "[Legends] No awake legend matches \"%s\". See sm_legends.", query);
			return Plugin_Handled;
		}
		legend = g_Legends[index];
		if (legend.classType == 0 || legend.health <= 0 || legend.robotHealth <= 0)
		{
			ReplyToCommand(client, "[Legends] %s cannot fight (no pool health left, or no class or robot health).", legend.name);
			return Plugin_Handled;
		}
	}
	else if (!Poll_Pick(legend))
	{
		ReplyToCommand(client, "[Legends] No awake legend can fight right now.");
		return Plugin_Handled;
	}

	char title[128], reason[128], opts[64];
	Legends_Title(legend, title, sizeof(title));
	opts[0] = '\0';
	if (health > 0)
	{
		Format(opts, sizeof(opts), " with %d health", health);
	}
	if (scale > 0.0)
	{
		Format(opts, sizeof(opts), "%s at size %.2f", opts, scale);
	}
	// The spawn's own health and size (#1081): taken by Spawn_Promote of this legend.
	SpawnOpts_SetNext(legend.id, health, scale);
	TitanLegendsEgg result = Legends_SpawnAt(client, legend, test ? LEGENDS_ORIGIN_TEST : LEGENDS_ORIGIN_POOL, false, reason, sizeof(reason));
	if (result != TitanLegendsEgg_Ok)
	{
		SpawnOpts_Reset();
		ReplyToCommand(client, "[Legends] Cannot bring %s: %s.", title, reason);
		return Plugin_Handled;
	}
	if (!g_bRobotServer)
	{
		ReplyToCommand(client, "[Legends] Bringing %s%s: a bot joins and becomes the neutral legend where you aimed%s.", title, opts, test ? " (test: nothing is reported to the pool)" : "");
		LogAction(client, -1, "\"%L\" spawned neutral legend %s (%s)%s%s", client, title, legend.id, opts, test ? " in test mode" : "");
		return Plugin_Handled;
	}
	ReplyToCommand(client, "[Legends] Spawned %s%s%s.", title, opts, test ? " (test: nothing is reported to the pool)" : "");
	LogAction(client, -1, "\"%L\" spawned legend %s (%s)%s%s", client, title, legend.id, opts, test ? " in test mode" : "");
	return Plugin_Handled;
}

public Action Command_DespawnLegend(int client, int args)
{
	if (g_iBoss == 0)
	{
		ReplyToCommand(client, "[Legends] No legend is on this server.");
		return Plugin_Handled;
	}
	char title[128];
	Legends_Title(g_Boss, title, sizeof(title));
	LogAction(client, -1, "\"%L\" removed legend %s (%s)", client, title, g_Boss.id);
	Fight_Despawn("was removed by an admin");
	ReplyToCommand(client, "[Legends] Removed %s.", title);
	return Plugin_Handled;
}

public Action Command_Legends(int client, int args)
{
	if (g_iLegendCount == 0)
	{
		ReplyToCommand(client, "[Legends] None awake in the last poll (event off, or the API has not answered yet).");
		return Plugin_Handled;
	}
	ReplyToCommand(client, "[Legends] %d awake%s:", g_iLegendCount, Poll_IsLive() ? "" : " (the poll is stale)");
	for (int i = 0; i < g_iLegendCount; i++)
	{
		char title[128], pool[16], poolMax[16];
		Legends_Title(g_Legends[i], title, sizeof(title));
		Titan_FormatNumber(g_Legends[i].health, pool, sizeof(pool));
		Titan_FormatNumber(g_Legends[i].maxHealth, poolMax, sizeof(poolMax));
		ReplyToCommand(client, "  %s  id %s  pool %s / %s HP  power %s%s", title, g_Legends[i].id, pool, poolMax,
			g_Legends[i].power, (g_iBoss != 0 && StrEqual(g_Boss.id, g_Legends[i].id)) ? "  [on this server]" : "");
	}
	return Plugin_Handled;
}
