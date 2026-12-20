// titan-mvm: the Raid and Demolition runs (#1095). Raid (Renown raid.inc, raid_capture.inc,
// raid_points.inc): capture points on the robots' side of the route, one live at a time, by
// standing on them; a robot on the point holds it, an empty point drains. Demolition
// (renowntf/renown#8, its second raid): robot sentries along the back of the route, all live at
// once; their health follows the robots' own scale (defenders and x1000) and one hit takes at most
// titan_mvm_run_hit_cap (a share of its health), so x1000 weapons need several hits too.

#define RAID_POINT_MODEL "models/props_gameplay/cap_point_base.mdl"
#define RAID_TARGET_MODEL "models/buildables/sentry3.mdl"
#define RAID_SOUND_ATTACK "vo/announcer_attack_controlpoints.mp3"
#define RAID_SOUND_CAPTURED "vo/announcer_we_captured_control.mp3"
#define RAID_SOUND_EXPLODE "weapons/sentry_explode.wav"
#define RAID_EXPLOSION "ExplosionCore_buildings"
#define RAID_HEIGHT 128.0         // a player counts on a point this far above or below it

static int g_iRaidKind;
static int g_iRaidCount;
static int g_iRaidAt;             // Raid: the live point; Demolition: sentries destroyed
static float g_fRaidProgress;
static float g_fRaidPos[RUN_POINTS_MAX][3];
static int g_iRaidProp[RUN_POINTS_MAX];
static int g_iRaidGlow[RUN_POINTS_MAX];
static int g_iRaidHealth[RUN_POINTS_MAX];
static int g_iRaidMaxHealth;

void Raid_OnMapStart()
{
	PrecacheModel(RAID_POINT_MODEL, true);
	PrecacheModel(RAID_TARGET_MODEL, true);
	PrecacheSound(RAID_SOUND_ATTACK, true);
	PrecacheSound(RAID_SOUND_CAPTURED, true);
	PrecacheSound(RAID_SOUND_EXPLODE, true);
	Titan_PrecacheParticle(RAID_EXPLOSION);
	g_iRaidKind = RUN_NONE;
	g_iRaidCount = 0;
}

static int Raid_Letter(int index)
{
	return 'A' + index;
}

/** The wave started: the points or sentries stand on the robots' side of the route. */
bool Raid_Start(int kind)
{
	float length = Route_Plan();
	if (length < RUN_ROUTE_MIN)
	{
		return false;
	}
	Raid_Stop();
	g_iRaidKind = kind;
	g_iRaidCount = kind == RUN_RAID ? Run_PointCount(length) : RUN_TARGETS;
	g_iRaidAt = 0;
	g_fRaidProgress = 0.0;
	g_iRaidMaxHealth = Run_TargetHealth(RUN_TARGET_HEALTH, Scale_Health(Scale_Defenders()));
	char text[48];
	for (int i = 0; i < g_iRaidCount; i++)
	{
		Route_At(Run_MarkAt(length, i, g_iRaidCount, RUN_TARGET_FROM), g_fRaidPos[i]);
		if (kind == RUN_DEMOLITION)
		{
			g_iRaidHealth[i] = g_iRaidMaxHealth;
			g_iRaidProp[i] = Raid_Spawn(RAID_TARGET_MODEL, g_fRaidPos[i], i, true);
			if (g_iRaidProp[i] == INVALID_ENT_REFERENCE)
			{
				Raid_Stop();
				return false;
			}
			g_iRaidGlow[i] = Raid_Glow(g_iRaidProp[i], i);
			FormatEx(text, sizeof(text), "Robot sentry %c", Raid_Letter(i));
			Route_Annotate(2 + i, g_fRaidPos[i], 0, text, 9999.0);
		}
	}
	if (kind == RUN_RAID)
	{
		Raid_ShowPoint();
		EmitSoundToAll(RAID_SOUND_ATTACK);
	}
	LogMessage("titan-mvm: %s run with %d %s, route %.0f units%s", g_sRunNames[kind], g_iRaidCount, kind == RUN_RAID ? "points" : "robot sentries", length, kind == RUN_RAID ? "" : " (sentry health scaled)");
	return true;
}

/** Raid: the live point gets its base and a marker. */
static void Raid_ShowPoint()
{
	Raid_Remove(0);
	g_iRaidProp[0] = Raid_Spawn(RAID_POINT_MODEL, g_fRaidPos[g_iRaidAt], g_iRaidAt, false);
	char text[48];
	FormatEx(text, sizeof(text), "Capture point %c", Raid_Letter(g_iRaidAt));
	Route_Annotate(2, g_fRaidPos[g_iRaidAt], 0, text, 9999.0);
}

static int Raid_Spawn(const char[] model, const float pos[3], int index, bool target)
{
	int entity = CreateEntityByName("prop_dynamic_override");
	if (entity == -1)
	{
		return INVALID_ENT_REFERENCE;
	}
	char name[40];
	FormatEx(name, sizeof(name), "titan_mvm_run_%d", index);
	DispatchKeyValue(entity, "targetname", name);
	DispatchKeyValue(entity, "model", model);
	DispatchKeyValue(entity, "solid", target ? "6" : "0");
	if (target)
	{
		DispatchKeyValue(entity, "skin", "1");
		DispatchKeyValue(entity, "health", "1000000");
	}
	TeleportEntity(entity, pos, NULL_VECTOR, NULL_VECTOR);
	DispatchSpawn(entity);
	if (target)
	{
		SetEntProp(entity, Prop_Data, "m_takedamage", 2);
		SDKHook(entity, SDKHook_OnTakeDamage, Raid_OnTakeDamage);
	}
	return EntIndexToEntRef(entity);
}

/** A red outline through walls (stock tf_glow). */
static int Raid_Glow(int prop, int index)
{
	if (EntRefToEntIndex(prop) == INVALID_ENT_REFERENCE)
	{
		return INVALID_ENT_REFERENCE;
	}
	int glow = CreateEntityByName("tf_glow");
	if (glow == -1)
	{
		return INVALID_ENT_REFERENCE;
	}
	char name[40];
	FormatEx(name, sizeof(name), "titan_mvm_run_%d", index);
	DispatchKeyValue(glow, "target", name);
	DispatchKeyValue(glow, "GlowColor", "255 80 80 255");
	DispatchSpawn(glow);
	AcceptEntityInput(glow, "Enable");
	return EntIndexToEntRef(glow);
}

/** Demolition: the plugin keeps the sentry's health; defenders' hits count, capped. */
public Action Raid_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	int index = Raid_IndexOf(victim);
	if (index != -1 && attacker >= 1 && attacker <= MaxClients && IsClientInGame(attacker)
		&& GetClientTeam(attacker) == view_as<int>(TFTeam_Red) && g_iRaidHealth[index] > 0)
	{
		float hit = Run_CapHit(damage, g_iRaidMaxHealth, g_cvRunHitCap.FloatValue);
		g_iRaidHealth[index] -= RoundToCeil(hit);
	}
	damage = 0.0;
	return Plugin_Changed;
}

static int Raid_IndexOf(int entity)
{
	int ref = EntIndexToEntRef(entity);
	for (int i = 0; i < g_iRaidCount; i++)
	{
		if (g_iRaidProp[i] == ref)
		{
			return i;
		}
	}
	return -1;
}

/** Every run tick: the capture bar, or the sentries that fell. */
void Raid_Tick()
{
	if (g_iRaidKind == RUN_RAID)
	{
		Raid_TickPoint();
		return;
	}
	for (int i = 0; i < g_iRaidCount; i++)
	{
		if (g_iRaidHealth[i] > 0 || g_iRaidProp[i] == INVALID_ENT_REFERENCE)
		{
			continue;
		}
		Titan_CreateParticleAt(RAID_EXPLOSION, g_fRaidPos[i], 3.0);
		EmitAmbientSound(RAID_SOUND_EXPLODE, g_fRaidPos[i]);
		Raid_Remove(i);
		g_iRaidAt++;
		char text[80];
		FormatEx(text, sizeof(text), "Robot sentry %c is destroyed (%d of %d).", Raid_Letter(i), g_iRaidAt, g_iRaidCount);
		Run_Step(text);
		if (g_iRaidAt >= g_iRaidCount)
		{
			Run_End(true, "every robot sentry is destroyed");
			return;
		}
	}
}

static void Raid_TickPoint()
{
	int defenders = 0, robots = 0;
	float pos[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || Civilian_Is(client))
		{
			continue;
		}
		GetClientAbsOrigin(client, pos);
		if (FloatAbs(pos[2] - g_fRaidPos[g_iRaidAt][2]) > RAID_HEIGHT)
		{
			continue;
		}
		pos[2] = g_fRaidPos[g_iRaidAt][2];
		if (GetVectorDistance(pos, g_fRaidPos[g_iRaidAt]) > RUN_CAPTURE_RADIUS)
		{
			continue;
		}
		int team = GetClientTeam(client);
		if (team == view_as<int>(TFTeam_Red) && !IsFakeClient(client))
		{
			defenders++;
		}
		else if (team == view_as<int>(TFTeam_Blue))
		{
			robots++;
		}
	}
	g_fRaidProgress = Run_CaptureStep(g_fRaidProgress, defenders, robots, RUN_TICK, RUN_CAPTURE_SECONDS, RUN_DECAY_SECONDS);
	int color[4] = { 255, 255, 255, 200 };
	if (robots > 0)
	{
		Raid_Color(color, 120, 160, 255);
	}
	else if (defenders > 0)
	{
		Raid_Color(color, 255, 90, 70);
	}
	Route_Ring(g_fRaidPos[g_iRaidAt], RUN_CAPTURE_RADIUS, color, RUN_TICK + 0.1);
	if (g_fRaidProgress < 1.0)
	{
		return;
	}
	EmitSoundToAll(RAID_SOUND_CAPTURED);
	char text[80];
	FormatEx(text, sizeof(text), "Point %c is captured (%d of %d).", Raid_Letter(g_iRaidAt), g_iRaidAt + 1, g_iRaidCount);
	g_iRaidAt++;
	g_fRaidProgress = 0.0;
	Run_Step(text);
	if (g_iRaidAt >= g_iRaidCount)
	{
		Run_End(true, "every point is captured");
		return;
	}
	Raid_ShowPoint();
}

static void Raid_Color(int color[4], int r, int g, int b)
{
	color[0] = r;
	color[1] = g;
	color[2] = b;
	color[3] = 220;
}

void Raid_State(char[] state, int maxlen)
{
	if (g_iRaidKind == RUN_RAID)
	{
		int at = g_iRaidAt < g_iRaidCount ? g_iRaidAt : g_iRaidCount - 1;
		FormatEx(state, maxlen, "Point %c %d%% · %d of %d", Raid_Letter(at), RoundToFloor(g_fRaidProgress * 100.0), at + 1, g_iRaidCount);
		return;
	}
	int health = 0;
	for (int i = 0; i < g_iRaidCount; i++)
	{
		health += g_iRaidHealth[i] > 0 ? g_iRaidHealth[i] : 0;
	}
	FormatEx(state, maxlen, "%d of %d robot sentries left · %d HP", g_iRaidCount - g_iRaidAt, g_iRaidCount, health);
}

static void Raid_Remove(int index)
{
	int entity = EntRefToEntIndex(g_iRaidProp[index]);
	if (entity > 0)
	{
		RemoveEntity(entity);
	}
	g_iRaidProp[index] = INVALID_ENT_REFERENCE;
	entity = EntRefToEntIndex(g_iRaidGlow[index]);
	if (entity > 0)
	{
		RemoveEntity(entity);
	}
	g_iRaidGlow[index] = INVALID_ENT_REFERENCE;
}

/** The points and sentries go (end of the run, map change, plugin end). */
void Raid_Stop()
{
	for (int i = 0; i < RUN_POINTS_MAX; i++)
	{
		Raid_Remove(i);
	}
	g_iRaidKind = RUN_NONE;
	g_iRaidCount = 0;
	g_iRaidAt = 0;
	g_fRaidProgress = 0.0;
}
