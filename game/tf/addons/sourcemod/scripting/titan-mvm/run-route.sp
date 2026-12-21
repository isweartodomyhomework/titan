// titan-mvm: the route of an Escort, Raid or Demolition run (#1095). TF2's own nav mesh walks
// from the defenders' spawn to the robots' main spawn (VScript NavMesh, as titan/spots.inc); the
// route stops RUN_SAFE_DISTANCE short of the robots' spawns (#285). Also the markers on it:
// annotations and capture rings, all stock TF2.

#define ROUTE_POINTS_MAX 64
#define ROUTE_STEP 150          // nav points closer than this are merged
#define ROUTE_RAW_MAX 120       // nav points the script sends at most (about 20 bytes each)
#define ROUTE_REPLY_BYTES 4096
#define ROUTE_SPAWN_CLEAR 400.0 // no route inside the defenders' spawn
#define ROUTE_ANNOTATION 10950  // annotation ids 10950 to 10959
#define ROUTE_ANNOTATIONS 10

// TF nav attributes: SPAWN_ROOM_RED 2, SPAWN_ROOM_BLUE 4.
static const char g_sRouteScript[] =
	"function TitanRun_Route(sx, sy, sz, ex, ey, ez, step, most) {\n"
... "	local a = NavMesh.GetNearestNavArea(Vector(sx, sy, sz), 512, false, true)\n"
... "	local b = NavMesh.GetNearestNavArea(Vector(ex, ey, ez), 512, false, true)\n"
... "	local t = {}, ok = false\n"
... "	if (a != null && b != null) {\n"
... "		foreach (team in [2, 3, -2]) {\n"
... "			t = {}\n"
... "			if (NavMesh.GetNavAreasFromBuildPath(a, b, b.GetCenter(), 0, team, false, t) && t.len() > 0) {\n"
... "				ok = true\n"
... "				break\n"
... "			}\n"
... "		}\n"
... "	}\n"
... "	local s = \"tr\", last = null, n = 0\n"
... "	for (local i = 0; ok && n < most && (\"area\" + i) in t; i++) {\n"
... "		local area = t[\"area\" + i]\n"
... "		if (area.HasAttributeTF(6))\n"
... "			continue\n"
... "		local p = area.GetCenter()\n"
... "		if (last != null && (p - last).Length() < step)\n"
... "			continue\n"
... "		last = p\n"
... "		n++\n"
... "		s += format(\";%.0f %.0f %.0f\", p.x, p.y, p.z)\n"
... "	}\n"
... "	self.KeyValueFromString(\"targetname\", s)\n"
... "}\n";

static int g_iRouteScript = INVALID_ENT_REFERENCE;
static bool g_bRoutePlanned;
static float g_fRoute[ROUTE_POINTS_MAX][3];
static int g_iRoutePoints;
static float g_fRouteLength;
static int g_iRouteBeam;
static int g_iRouteHalo;
// Route_Build's buffers, kept off the plugin stack.
static char g_sRouteReply[ROUTE_REPLY_BYTES];
static char g_sRouteParts[ROUTE_RAW_MAX + 1][24];
static float g_fRouteRaw[ROUTE_RAW_MAX][3];

void Route_OnMapStart()
{
	g_iRouteScript = INVALID_ENT_REFERENCE;
	g_bRoutePlanned = false;
	g_iRoutePoints = 0;
	g_fRouteLength = 0.0;
	g_iRouteBeam = PrecacheModel("materials/sprites/laserbeam.vmt", true);
	g_iRouteHalo = PrecacheModel("materials/sprites/halo01.vmt", true);
}

void Route_Cleanup()
{
	int ent = EntRefToEntIndex(g_iRouteScript);
	if (ent > 0)
	{
		RemoveEntity(ent);
	}
	g_iRouteScript = INVALID_ENT_REFERENCE;
}

float Route_Length()
{
	return g_fRouteLength;
}

/** The route of this map, planned once a map; its length, 0 when there is none. */
float Route_Plan()
{
	if (g_bRoutePlanned)
	{
		return g_fRouteLength;
	}
	g_bRoutePlanned = true;
	g_iRoutePoints = 0;
	g_fRouteLength = 0.0;
	float red[3], blu[3];
	if (!Route_SpawnCentre(view_as<int>(TFTeam_Red), red) || !Route_RobotSpawn(red, blu) || !Route_Build(red, blu))
	{
		LogMessage("titan-mvm: no Escort, Raid or Demolition route on this map");
		return 0.0;
	}
	for (int i = 1; i < g_iRoutePoints; i++)
	{
		g_fRouteLength += GetVectorDistance(g_fRoute[i - 1], g_fRoute[i]);
	}
	if (g_fRouteLength < RUN_ROUTE_MIN)
	{
		LogMessage("titan-mvm: the run route is only %.0f units, %.0f needed", g_fRouteLength, RUN_ROUTE_MIN);
		g_fRouteLength = 0.0;
	}
	return g_fRouteLength;
}

/** The middle of a team's spawn points (also run-fort-spot.sp). */
bool Route_SpawnCentre(int team, float centre[3])
{
	centre[0] = centre[1] = centre[2] = 0.0;
	int count = 0, entity = -1;
	float pos[3];
	while ((entity = FindEntityByClassname(entity, "info_player_teamspawn")) != -1)
	{
		if (GetEntProp(entity, Prop_Send, "m_iTeamNum") != team)
		{
			continue;
		}
		GetEntPropVector(entity, Prop_Send, "m_vecOrigin", pos);
		AddVectors(centre, pos, centre);
		count++;
	}
	if (count == 0)
	{
		return false;
	}
	ScaleVector(centre, 1.0 / float(count));
	return true;
}

/** A robots' main spawn: not one of the missions' sniper, spy or engineer spawns. */
static bool Route_IsRobotSpawn(int entity)
{
	if (GetEntProp(entity, Prop_Send, "m_iTeamNum") != view_as<int>(TFTeam_Blue))
	{
		return false;
	}
	char name[64];
	GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
	return StrContains(name, "mission", false) == -1;
}

/** The goal: the robots' spawn named "spawnbot", else their main spawn farthest from `red` (also run-fort-spot.sp). */
bool Route_RobotSpawn(const float red[3], float blu[3])
{
	int entity = -1;
	float best = -1.0, pos[3];
	char name[64];
	while ((entity = FindEntityByClassname(entity, "info_player_teamspawn")) != -1)
	{
		if (!Route_IsRobotSpawn(entity))
		{
			continue;
		}
		GetEntPropVector(entity, Prop_Send, "m_vecOrigin", pos);
		GetEntPropString(entity, Prop_Data, "m_iName", name, sizeof(name));
		float distance = StrEqual(name, "spawnbot", false) ? 1.0e9 : GetVectorDistance(pos, red);
		if (distance > best)
		{
			best = distance;
			Route_Copy(pos, blu);
		}
	}
	return best >= 0.0;
}

/** How close the nearest robots' main spawn is to `pos` (also run-engineers.sp). */
float Route_RobotDistance(const float pos[3])
{
	float nearest = 1.0e9, spawn[3];
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "info_player_teamspawn")) != -1)
	{
		if (Route_IsRobotSpawn(entity))
		{
			GetEntPropVector(entity, Prop_Send, "m_vecOrigin", spawn);
			float distance = GetVectorDistance(pos, spawn);
			nearest = distance < nearest ? distance : nearest;
		}
	}
	return nearest;
}

static int Route_Script()
{
	int ent = EntRefToEntIndex(g_iRouteScript);
	if (ent > 0)
	{
		return ent;
	}
	ent = CreateEntityByName("logic_script");
	if (ent == -1)
	{
		return -1;
	}
	DispatchKeyValue(ent, "targetname", "titan_mvm_route");
	DispatchSpawn(ent);
	SetVariantString(g_sRouteScript);
	AcceptEntityInput(ent, "RunScriptCode");
	g_iRouteScript = EntIndexToEntRef(ent);
	return ent;
}

/** Asks the nav mesh for the path and keeps the part between the spawns. */
static bool Route_Build(const float red[3], const float blu[3])
{
	int ent = Route_Script();
	if (ent == -1)
	{
		return false;
	}
	char cmd[192];
	FormatEx(cmd, sizeof(cmd), "TitanRun_Route(%.1f, %.1f, %.1f, %.1f, %.1f, %.1f, %d, %d)", red[0], red[1], red[2], blu[0], blu[1], blu[2], ROUTE_STEP, ROUTE_RAW_MAX);
	DispatchKeyValue(ent, "targetname", "");
	SetVariantString(cmd);
	AcceptEntityInput(ent, "RunScriptCode"); // runs now, in this frame
	GetEntPropString(ent, Prop_Data, "m_iName", g_sRouteReply, sizeof(g_sRouteReply));
	int count = ExplodeString(g_sRouteReply, ";", g_sRouteParts, sizeof(g_sRouteParts), sizeof(g_sRouteParts[]));
	if (count < 2 || !StrEqual(g_sRouteParts[0], "tr"))
	{
		return false;
	}
	float raw[3];
	int n = 0;
	char xyz[3][12];
	for (int i = 1; i < count; i++)
	{
		if (n < ROUTE_RAW_MAX && ExplodeString(g_sRouteParts[i], " ", xyz, sizeof(xyz), sizeof(xyz[])) == 3)
		{
			raw[0] = StringToFloat(xyz[0]);
			raw[1] = StringToFloat(xyz[1]);
			raw[2] = StringToFloat(xyz[2]);
			Route_Copy(raw, g_fRouteRaw[n++]);
		}
	}
	if (n < 2)
	{
		return false;
	}
	// The nav mesh may list the path from either end: the route starts at the defenders.
	bool reversed = GetVectorDistance(g_fRouteRaw[0], red) > GetVectorDistance(g_fRouteRaw[n - 1], red);
	for (int i = 0; i < n && g_iRoutePoints < ROUTE_POINTS_MAX; i++)
	{
		int at = reversed ? n - 1 - i : i;
		if (g_iRoutePoints == 0 && GetVectorDistance(g_fRouteRaw[at], red) < ROUTE_SPAWN_CLEAR)
		{
			continue;
		}
		if (!Run_SafeStart(Route_RobotDistance(g_fRouteRaw[at]), false))
		{
			break;
		}
		Route_Copy(g_fRouteRaw[at], g_fRoute[g_iRoutePoints++]);
	}
	return g_iRoutePoints >= 2;
}

int Route_Points()
{
	return g_iRoutePoints;
}

void Route_Point(int index, float pos[3])
{
	Route_Copy(g_fRoute[index < 0 ? 0 : (index >= g_iRoutePoints ? g_iRoutePoints - 1 : index)], pos);
}

static void Route_Copy(const float from[3], float to[3])
{
	to[0] = from[0];
	to[1] = from[1];
	to[2] = from[2];
}

/** The spot `distance` units along the route, on the ground. */
void Route_At(float distance, float pos[3])
{
	Route_Copy(g_fRoute[g_iRoutePoints - 1], pos);
	for (int i = 1; i < g_iRoutePoints; i++)
	{
		float leg = GetVectorDistance(g_fRoute[i - 1], g_fRoute[i]);
		if (distance <= leg && leg > 0.0)
		{
			float share = distance / leg;
			for (int k = 0; k < 3; k++)
			{
				pos[k] = g_fRoute[i - 1][k] + (g_fRoute[i][k] - g_fRoute[i - 1][k]) * share;
			}
			break;
		}
		distance -= leg;
	}
	Route_Ground(pos);
}

/** The route point index at or after `distance` units. */
int Route_IndexAt(float distance)
{
	float walked = 0.0;
	for (int i = 1; i < g_iRoutePoints; i++)
	{
		walked += GetVectorDistance(g_fRoute[i - 1], g_fRoute[i]);
		if (walked >= distance)
		{
			return i;
		}
	}
	return g_iRoutePoints - 1;
}

/** How close the nearest route point is to `pos`; -1 when the map has no route (run-engineers.sp). */
float Route_Nearest(const float pos[3])
{
	if (g_iRoutePoints == 0)
	{
		return -1.0;
	}
	float nearest = 1.0e9;
	for (int i = 0; i < g_iRoutePoints; i++)
	{
		float distance = GetVectorDistance(pos, g_fRoute[i]);
		nearest = distance < nearest ? distance : nearest;
	}
	return nearest;
}

static void Route_Ground(float pos[3])
{
	float from[3], to[3];
	Route_Copy(pos, from);
	from[2] += 48.0;
	Route_Copy(pos, to);
	to[2] -= 256.0;
	Handle trace = TR_TraceRayEx(from, to, MASK_PLAYERSOLID_BRUSHONLY, RayType_EndPoint);
	if (TR_DidHit(trace))
	{
		TR_GetEndPosition(pos, trace);
	}
	delete trace;
}

/** A marker over `pos` (or over `follow`) for every defender, with the distance to it. */
void Route_Annotate(int slot, const float pos[3], int follow, const char[] text, float lifetime)
{
	Event event = CreateEvent("show_annotation");
	if (event == null)
	{
		return;
	}
	int bits = 0;
	for (int client = 1; client <= MaxClients && client < 32; client++)
	{
		if (Mvm_IsHuman(client))
		{
			bits |= 1 << client;
		}
	}
	event.SetFloat("worldPosX", pos[0]);
	event.SetFloat("worldPosY", pos[1]);
	event.SetFloat("worldPosZ", pos[2] + 64.0);
	event.SetInt("id", ROUTE_ANNOTATION + slot % ROUTE_ANNOTATIONS);
	event.SetString("text", text);
	event.SetFloat("lifetime", lifetime);
	event.SetInt("visibilityBitfield", bits);
	event.SetInt("follow_entindex", follow);
	event.SetBool("show_distance", true);
	event.SetString("play_sound", "misc/null.wav");
	event.SetBool("show_effect", false);
	event.Fire();
}

/** Removes every marker of the run. */
void Route_Hide()
{
	for (int slot = 0; slot < ROUTE_ANNOTATIONS; slot++)
	{
		Event event = CreateEvent("hide_annotation");
		if (event != null)
		{
			event.SetInt("id", ROUTE_ANNOTATION + slot);
			event.Fire();
		}
	}
}

/** A ring on the ground around `pos` for one tick (capture points). */
void Route_Ring(const float pos[3], float radius, const int color[4], float life)
{
	float centre[3];
	Route_Copy(pos, centre);
	centre[2] += 8.0;
	TE_SetupBeamRingPoint(centre, radius * 2.0 - 1.0, radius * 2.0, g_iRouteBeam, g_iRouteHalo, 0, 10, life, 6.0, 0.0, color, 10, 0);
	TE_SendToAll();
}
