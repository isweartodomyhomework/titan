// titan-mvm: the Defend the Fort run (#1142, ported from renowntf/renown#185). At the first wave
// start the fort, a stock TF2 model (titan_mvm_fort_model, checked on the server like the Civilian
// of #865), stands on TF2's own nav mesh next to the bomb hatch (func_capturezone, found by
// run-fort-spot.sp): past the hatch's edge, on the side the robots come from. Its health follows the defenders and x1000
// (Run_FortHealth); the robots' own pressure follows scale.sp.
//
// The hatch is shut for the run (its capture zone disabled), so the bomb carriers walk up to it
// and stay: the robots go for the fort instead of deploying. Robots in reach hit it, robots that
// see it shoot it, Tanks crush it on contact and a Sentry Buster blowing up next to it takes a
// fifth (Run_FortSiege, Run_FortBusterHit, at the robots' damage scale). Robot shots and blasts
// that land on it count too, at most titan_mvm_fort_hit_cap of its health a hit; defenders'
// damage never counts.
//
// Its health shows on TF2's boss bar (run-fort-bar.sp), on a marker over it and on the run HUD
// line. Heavy damage warns everyone in chat with a sound. The run is lost when it falls (the
// result screen of a deployed bomb, through run.sp) and won when titan_mvm_fort_seconds run out
// with it standing. Log lines: placed, heavy damage, destroyed.

#define FORT_MODEL "models/props_doomsday/power_core_type1b.mdl"
#define FORT_NAME "titan_mvm_fort"
#define FORT_SOUND_ALERT "ui/system_message_alert.wav"
#define FORT_SOUND_FALL "mvm/mvm_tank_explode.wav"
#define FORT_EXPLOSION "ExplosionCore_buildings"
#define FORT_EYE 40.0                 // robots aim this high above its foot
#define FORT_MARK_EVERY 8             // run ticks (2 s) between marker refreshes
#define FORT_MARK_SLOT 0

static ConVar g_cvFortSeconds;
static ConVar g_cvFortHitCap;
static ConVar g_cvFortModel;
static bool g_bFortModel;
static int g_iFortRoom = -1;        // this map: 1 a spot by the hatch, 0 none, -1 not looked
static int g_iFortProp = INVALID_ENT_REFERENCE;
static int g_iFortGlow = INVALID_ENT_REFERENCE;
static bool g_bFortShut;            // the plugin disabled the hatch
static float g_fFortHealth;
static int g_iFortMost;
static int g_iFortSteps;
static int g_iFortTicks;
static int g_iFortShown;
static float g_fFortWindowAt;
static float g_fFortWindowHealth;
static float g_fFortAlertAt = -1.0;
static char g_sFortLast[32];        // what hurt it last, for the log lines

void Fort_Init()
{
	g_cvRunOn[RUN_FORT] = CreateConVar("titan_mvm_fort", "1", "Offer the Defend the Fort run (keep the fort by the bomb hatch standing) in the mission menu of mvm_ maps (0 off)", _, true, 0.0, true, 1.0);
	g_cvFortSeconds = CreateConVar("titan_mvm_fort_seconds", "600", "Seconds the fort of a Defend the Fort run must stand to win", _, true, 120.0, true, 3600.0);
	g_cvFortHitCap = CreateConVar("titan_mvm_fort_hit_cap", "0.02", "Most of the fort's max health one robot shot or blast may take, as a share (0 off)", _, true, 0.0, true, 1.0);
	g_cvFortModel = CreateConVar("titan_mvm_fort_model", FORT_MODEL, "Model of the fort in a Defend the Fort run (stock TF2). Without this file on the server the run is not offered");
}

void Fort_OnMapStart()
{
	PrecacheSound(FORT_SOUND_ALERT, true);
	PrecacheSound(FORT_SOUND_FALL, true);
	Titan_PrecacheParticle(FORT_EXPLOSION);
	g_iFortRoom = -1;
	g_iFortProp = INVALID_ENT_REFERENCE;
	g_iFortGlow = INVALID_ENT_REFERENCE;
	g_iFortScript = INVALID_ENT_REFERENCE;
	g_bFortShut = false;
	FortBar_OnMapStart();
}

/** Once the convars are set: the run is offered only with the model on the server. */
void Fort_CheckModel()
{
	char model[PLATFORM_MAX_PATH];
	g_cvFortModel.GetString(model, sizeof(model));
	g_bFortModel = model[0] != '\0' && FileExists(model, true);
	if (g_bFortModel)
	{
		PrecacheModel(model, true);
	}
	else
	{
		LogMessage("titan-mvm: no fort model %s on this server: Defend the Fort is not offered", model);
	}
}

float Fort_Seconds()
{
	return g_cvFortSeconds.FloatValue;
}

/** run-menu.sp: whether this map has the model and a spot by the bomb hatch; `why` says why not. Looked up once a map. */
bool Fort_Room(char[] why, int maxlen)
{
	if (!g_bFortModel)
	{
		strcopy(why, maxlen, "no fort model on this server");
		return false;
	}
	if (g_iFortRoom == -1)
	{
		g_iFortRoom = Fort_Find() ? 1 : 0;
		if (g_iFortRoom == 0)
		{
			LogMessage("titan-mvm: no spot for the fort by a bomb hatch on this map: Defend the Fort is not offered");
		}
	}
	if (g_iFortRoom == 1)
	{
		return true;
	}
	strcopy(why, maxlen, "no room for the fort by the bomb hatch on this map");
	return false;
}


/** The wave started: the fort stands by the hatch and the hatch shuts. */
bool Fort_Start()
{
	Fort_Stop();
	char why[64];
	if (!Fort_Room(why, sizeof(why)))
	{
		LogMessage("titan-mvm: the fort cannot stand: %s", why);
		return false;
	}
	int defenders = Scale_Defenders();
	g_iFortMost = Run_FortHealth(defenders, Scale_X1000Damage());
	g_fFortHealth = float(g_iFortMost);
	if (!Fort_Spawn())
	{
		LogError("titan-mvm: the fort could not be made");
		return false;
	}
	Fort_ShutHatch(true);
	g_iFortSteps = 0;
	g_iFortTicks = 0;
	g_iFortShown = 0;
	g_fFortWindowAt = GetEngineTime();
	g_fFortWindowHealth = g_fFortHealth;
	g_fFortAlertAt = -1.0;
	strcopy(g_sFortLast, sizeof(g_sFortLast), "nothing");
	Fort_Mark(true);
	char model[PLATFORM_MAX_PATH];
	g_cvFortModel.GetString(model, sizeof(model));
	LogMessage("titan-mvm: Defend the Fort: the fort (%s) is placed at %.0f %.0f %.0f, %.0f units from the bomb hatch, %d HP for %d defenders; the hatch is shut", model, g_fFortSpot[0], g_fFortSpot[1], g_fFortSpot[2], GetVectorDistance(g_fFortSpot, g_fFortHatch), g_iFortMost, defenders);
	return true;
}

static bool Fort_Spawn()
{
	if (!Titan_CanSpawnEntity())
	{
		return false;
	}
	int entity = CreateEntityByName("prop_dynamic_override");
	if (entity == -1)
	{
		return false;
	}
	char model[PLATFORM_MAX_PATH];
	g_cvFortModel.GetString(model, sizeof(model));
	DispatchKeyValue(entity, "targetname", FORT_NAME);
	DispatchKeyValue(entity, "model", model);
	DispatchKeyValue(entity, "solid", "6");
	DispatchKeyValue(entity, "health", "1000000");
	float angles[3];
	angles[1] = g_fFortYaw;
	TeleportEntity(entity, g_fFortSpot, angles, NULL_VECTOR);
	DispatchSpawn(entity);
	SetEntProp(entity, Prop_Data, "m_takedamage", 2);
	SDKHook(entity, SDKHook_OnTakeDamage, Fort_OnTakeDamage);
	g_iFortProp = EntIndexToEntRef(entity);
	int glow = CreateEntityByName("tf_glow");
	if (glow != -1)
	{
		DispatchKeyValue(glow, "target", FORT_NAME);
		DispatchKeyValue(glow, "GlowColor", "90 200 255 255");
		DispatchSpawn(glow);
		AcceptEntityInput(glow, "Enable");
		g_iFortGlow = EntIndexToEntRef(glow);
	}
	return true;
}

/** The hatch shuts for the run (`shut`) and opens again after, only when the plugin shut it. */
static void Fort_ShutHatch(bool shut)
{
	if (!shut && !g_bFortShut)
	{
		return;
	}
	g_bFortShut = shut;
	int zone = -1;
	while ((zone = FindEntityByClassname(zone, "func_capturezone")) != -1)
	{
		AcceptEntityInput(zone, shut ? "Disable" : "Enable");
	}
}

/** A robot or something of theirs (a projectile, a Tank) on BLU. */
static bool Fort_IsRobots(int entity)
{
	if (entity >= 1 && entity <= MaxClients)
	{
		return IsClientInGame(entity) && GetClientTeam(entity) == view_as<int>(TFTeam_Blue);
	}
	return entity > MaxClients && IsValidEntity(entity) && HasEntProp(entity, Prop_Send, "m_iTeamNum")
		&& GetEntProp(entity, Prop_Send, "m_iTeamNum") == view_as<int>(TFTeam_Blue);
}

/** The plugin keeps the fort's health: robot shots and blasts count, capped; nothing else does. */
public Action Fort_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	if (g_RunPhase == RunPhase_Live && g_fFortHealth > 0.0 && (Fort_IsRobots(attacker) || Fort_IsRobots(inflictor)))
	{
		Fort_Hurt(Run_CapHit(damage, g_iFortMost, g_cvFortHitCap.FloatValue), "robot fire");
	}
	damage = 0.0;
	return Plugin_Changed;
}

/** Takes `amount` off; the run tick sees it fall (never inside a damage hook). */
static void Fort_Hurt(float amount, const char[] by)
{
	if (amount <= 0.0)
	{
		return;
	}
	g_fFortHealth -= amount;
	if (g_fFortHealth < 0.0)
	{
		g_fFortHealth = 0.0;
	}
	strcopy(g_sFortLast, sizeof(g_sFortLast), by);
}

public bool Fort_TraceSight(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

/** Every run tick: the siege, lost when it falls, won when the clock ran out, step XP each quarter. */
void Fort_Tick(float elapsed, float seconds)
{
	int prop = EntRefToEntIndex(g_iFortProp);
	if (prop == INVALID_ENT_REFERENCE && g_fFortHealth > 0.0)
	{
		Fort_Hurt(g_fFortHealth, "the map");
	}
	else if (prop != INVALID_ENT_REFERENCE)
	{
		Fort_Siege(prop);
	}
	int health = RoundToCeil(g_fFortHealth);
	int outcome = Run_FortOutcome(health, elapsed >= seconds);
	if (outcome < 0)
	{
		Fort_Fall();
		return;
	}
	if (outcome > 0)
	{
		Run_End(true, "the fort held");
		return;
	}
	Fort_Alert(health);
	int steps = Run_CivilianSteps(elapsed, seconds);
	if (steps > g_iFortSteps)
	{
		g_iFortSteps = steps;
		char held[16], text[96];
		Run_FormatClock(RoundToFloor(seconds * float(steps) / float(RUN_CIVILIAN_STEPS)), held, sizeof(held));
		FormatEx(text, sizeof(text), "%s held: the fort stands at %d%%.", held, Run_FortPercent(health, g_iFortMost));
		Run_Step(text);
	}
	FortBar_Tick(health, g_iFortMost);
	if (++g_iFortTicks % FORT_MARK_EVERY == 0)
	{
		Fort_Mark(false);
	}
}

/** The robots near it: in reach they hit it, from farther they shoot it when they see it; Tanks on it. */
static void Fort_Siege(int prop)
{
	float reach = 0.0, sight = 0.0, at[3], eye[3], target[3];
	target = g_fFortSpot;
	target[2] += FORT_EYE;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || !IsPlayerAlive(client) || GetClientTeam(client) != view_as<int>(TFTeam_Blue))
		{
			continue;
		}
		GetClientAbsOrigin(client, at);
		float distance = GetVectorDistance(at, g_fFortSpot);
		if (distance > RUN_FORT_SIGHT)
		{
			continue;
		}
		bool seen = false;
		if (distance > RUN_FORT_REACH)
		{
			GetClientEyePosition(client, eye);
			TR_TraceRayFilter(eye, target, MASK_SHOT, RayType_EndPoint, Fort_TraceSight);
			seen = !TR_DidHit() || TR_GetEntityIndex() == prop;
		}
		float weight = Run_FortWeight(GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0);
		switch (Run_FortReach(distance, seen))
		{
			case RUN_FORT_HITS: reach += weight;
			case RUN_FORT_SHOOTS: sight += weight;
		}
	}
	int tanks = 0, tank = -1;
	while ((tank = FindEntityByClassname(tank, "tank_boss")) != -1)
	{
		GetEntPropVector(tank, Prop_Send, "m_vecOrigin", at);
		if (GetVectorDistance(at, g_fFortSpot) <= RUN_FORT_TANK_REACH)
		{
			tanks++;
		}
	}
	float hurt = Run_FortSiege(reach, sight, tanks, Scale_Damage(Scale_Defenders()), RUN_TICK);
	Fort_Hurt(hurt, tanks > 0 ? "a Tank" : (reach > 0.0 ? "robots at the fort" : "robots shooting it"));
}

/** run.sp player_death during a live Defend the Fort run: a Sentry Buster blowing up next to it. */
void Fort_OnDeath(int victim)
{
	if (victim < 1 || victim > MaxClients || !IsClientInGame(victim) || GetClientTeam(victim) != view_as<int>(TFTeam_Blue) || g_fFortHealth <= 0.0)
	{
		return;
	}
	char model[PLATFORM_MAX_PATH];
	GetClientModel(victim, model, sizeof(model));
	if (StrContains(model, "sentry_buster", false) == -1)
	{
		return;
	}
	float at[3];
	GetClientAbsOrigin(victim, at);
	int hit = Run_FortBusterHit(GetVectorDistance(at, g_fFortSpot), g_iFortMost);
	if (hit > 0)
	{
		Fort_Hurt(float(hit), "a Sentry Buster");
		LogMessage("titan-mvm: a Sentry Buster blew up at the fort: %d HP", hit);
	}
}

/** Heavy damage (a tenth of its health in 5 s): chat and a sound for everyone, and a log line. */
static void Fort_Alert(int health)
{
	float now = GetEngineTime();
	int lost = RoundToFloor(g_fFortWindowHealth - g_fFortHealth);
	bool heavy = Run_FortHeavy(lost, g_iFortMost, RUN_FORT_HEAVY_SHARE);
	if (!heavy && now - g_fFortWindowAt < RUN_FORT_HEAVY_WINDOW)
	{
		return;
	}
	float window = now - g_fFortWindowAt;
	g_fFortWindowAt = now;
	g_fFortWindowHealth = g_fFortHealth;
	if (!heavy || !Run_FortAlertReady(now, g_fFortAlertAt, RUN_FORT_ALERT_GAP))
	{
		return;
	}
	g_fFortAlertAt = now;
	Titan_PrintToChatAll("The fort is under heavy attack: %d HP lost, %d%% left. Get to the bomb hatch!", lost, Run_FortPercent(health, g_iFortMost));
	EmitSoundToAll(FORT_SOUND_ALERT);
	LogMessage("titan-mvm: Defend the Fort: heavy damage, %d HP in %.1f s (last %s), %d/%d left", lost, window, g_sFortLast, health, g_iFortMost);
}

/** The fort is down: the blast, the log line, then the run is lost like a deployed bomb. */
static void Fort_Fall()
{
	Titan_CreateParticleAt(FORT_EXPLOSION, g_fFortSpot, 3.0);
	EmitAmbientSound(FORT_SOUND_FALL, g_fFortSpot);
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	LogMessage("titan-mvm: Defend the Fort: the fort is destroyed on %s (last hit: %s, %d HP, %d defenders)", map, g_sFortLast, g_iFortMost, Scale_Defenders());
	Run_End(false, "the fort is destroyed");
}

/** A marker over the fort with its health, refreshed when it changed (or `all`). */
static void Fort_Mark(bool all)
{
	int health = RoundToCeil(g_fFortHealth);
	if (!all && health == g_iFortShown)
	{
		return;
	}
	g_iFortShown = health;
	char text[48];
	FormatEx(text, sizeof(text), "The fort  %d HP", health);
	Route_Annotate(FORT_MARK_SLOT, g_fFortSpot, 0, text, 9999.0);
}

/** The run HUD line: "Fort 4210/5500 HP". */
void Fort_State(char[] state, int maxlen)
{
	FormatEx(state, maxlen, "Fort %d/%d HP", RoundToCeil(g_fFortHealth), g_iFortMost);
}

/** The fort goes and the hatch opens (end of the run, map change, plugin end). */
void Fort_Stop()
{
	int prop = EntRefToEntIndex(g_iFortProp);
	if (prop != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(prop);
	}
	int glow = EntRefToEntIndex(g_iFortGlow);
	if (glow != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(glow);
	}
	g_iFortProp = INVALID_ENT_REFERENCE;
	g_iFortGlow = INVALID_ENT_REFERENCE;
	g_fFortHealth = 0.0;
	Fort_ShutHatch(false);
	FortBar_Clear();
}

void Fort_Cleanup()
{
	Fort_Stop();
	Fort_SpotCleanup();
}
