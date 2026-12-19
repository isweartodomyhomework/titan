// titan-mvm: robots follow the number of human defenders (titantf/titan#615, #1073). Six defenders
// play a mission as designed. Fewer make robots and tanks weaker (health and damage), make waves
// smaller and allow fewer robots alive at once; more (up to tf_mvm_defenders_team_size, 10 on titan)
// give them more health. Only on mvm_ maps: Attack on Teufort on other maps keeps its balance.
//
// Health and damage: TF2's own population multipliers, tf_populator_health_multiplier as robots
// and tanks spawn, tf_populator_damage_multiplier on every robot hit. The legacy mvmbalancer.smx
// did the same with attributes on each robot.
//
// Smaller waves (#1073): scale-wave.sp. Fewer alive at once: tf_mvm_max_invaders (TF2's limit of
// live robots, 22) drops by titan_mvm_scale_alive percent per missing defender, never under one
// more than the mission's biggest SpawnCount (a group that never fits would stall the wave), and is
// put back at 6 defenders, at a map end and when the plugin unloads.
//
// x1000 (titantf/titan#915): while TF2x1000 runs (tf2x1000_enabled 1) the defenders have x1000
// weapons and the robots do not, so robot and tank health and robot damage get one more factor on
// top (titan_mvm_scale_x1000_*, set in the MvM map configs). Normal MvM and Machine Attacks keep x1.
// The pure part (the cut, which robot stays, the alive limit) is in scale-pure.sp.

static ConVar g_cvScale;
static ConVar g_cvScaleHealth;
static ConVar g_cvScaleDamage;
static ConVar g_cvScaleExtra;
ConVar g_cvScaleCount;
static ConVar g_cvScaleAlive;
static ConVar g_cvScaleTest;
ConVar g_cvScaleX1000Health;
ConVar g_cvScaleX1000Damage;
static ConVar g_cvMaxInvaders;
int g_iScaleDefenders = -1;
bool g_bScaleX1000;
int g_iScaleAliveBase = -1;  // the server's own tf_mvm_max_invaders
static int g_iScaleAliveCap = -1;   // the value set here, -1 none
static bool g_bScaleSelf;           // tf_mvm_max_invaders is being set here
static char g_sScalePop[PLATFORM_MAX_PATH];
static int g_iScalePopLeast;

void Scale_Init()
{
	g_cvScale = CreateConVar("titan_mvm_scale", "1", "Scale robots to the number of human defenders on mvm_ maps (0 off)", _, true, 0.0, true, 1.0);
	g_cvScaleHealth = CreateConVar("titan_mvm_scale_health", "10", "Percent robot and tank health taken off per defender below 6", _, true, 0.0, true, 15.0);
	g_cvScaleDamage = CreateConVar("titan_mvm_scale_damage", "10", "Percent robot damage taken off per defender below 6", _, true, 0.0, true, 15.0);
	g_cvScaleExtra = CreateConVar("titan_mvm_scale_extra", "10", "Percent robot and tank health added per defender above 6", _, true, 0.0, true, 50.0);
	g_cvScaleCount = CreateConVar("titan_mvm_scale_count", "10", "Percent fewer plain robots per wave per defender below 6 (giants, tanks, support and mission robots all stay)", _, true, 0.0, true, 15.0);
	g_cvScaleAlive = CreateConVar("titan_mvm_scale_alive", "10", "Percent fewer robots alive at once (tf_mvm_max_invaders) per defender below 6", _, true, 0.0, true, 10.0);
	g_cvScaleTest = CreateConVar("titan_mvm_scale_defenders", "0", "Tests: scale as if this many defenders were on RED (0 counts the humans)", _, true, 0.0, true, 10.0);
	g_cvScaleX1000Health = CreateConVar("titan_mvm_scale_x1000_health", "8", "Robot and tank health factor on top of the defender scaling while TF2x1000 is on", _, true, 1.0, true, 50.0);
	g_cvScaleX1000Damage = CreateConVar("titan_mvm_scale_x1000_damage", "1.5", "Robot damage factor on top of the defender scaling while TF2x1000 is on", _, true, 1.0, true, 10.0);
	g_cvScale.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleX1000Health.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleX1000Damage.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleHealth.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleDamage.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleExtra.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleCount.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleAlive.AddChangeHook(Scale_OnCvarChanged);
	g_cvScaleTest.AddChangeHook(Scale_OnCvarChanged);
	g_cvMaxInvaders = FindConVar("tf_mvm_max_invaders");
	if (g_cvMaxInvaders != null)
	{
		g_iScaleAliveBase = g_cvMaxInvaders.IntValue;
		g_cvMaxInvaders.AddChangeHook(Scale_OnInvadersChanged);
	}
	HookEvent("player_team", Event_ScaleTeam);
	HookEvent("player_spawn", Event_ScaleSpawn);
	HookEvent("player_death", Event_ScaleDeath, EventHookMode_Pre);
	HookEvent("mvm_wave_complete", Event_ScaleWaveEnd);
	HookEvent("mvm_wave_failed", Event_ScaleWaveEnd);
	HookEvent("mvm_mission_complete", Event_ScaleWaveEnd);
}

public void Scale_OnCvarChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	g_iScaleDefenders = -1;
	Scale_Update();
}

/** A config or staff changed tf_mvm_max_invaders: that is the server's value from now on. */
public void Scale_OnInvadersChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	if (g_bScaleSelf)
	{
		return;
	}
	g_iScaleAliveBase = StringToInt(newValue);
	g_iScaleAliveCap = -1;
	g_iScaleDefenders = -1;
	RequestFrame(Frame_ScaleUpdate);
}

public void Event_ScaleTeam(Event event, const char[] name, bool dontBroadcast)
{
	// player_team fires before the player is on the new team
	RequestFrame(Frame_ScaleUpdate);
}

public void Frame_ScaleUpdate(any unused)
{
	Scale_Update();
}

/** Human players on RED (the defenders), or titan_mvm_scale_defenders while a test sets it. */
int Scale_Defenders()
{
	if (g_cvScaleTest.IntValue > 0)
	{
		return g_cvScaleTest.IntValue;
	}
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Mvm_IsHuman(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red))
		{
			count++;
		}
	}
	return count;
}

bool Scale_Active()
{
	return g_cvScale.BoolValue && Mvm_MapContains("mvm_") && Mvm_Playing();
}

/** TF2x1000 is on for this map (tf2x1000_enabled 1; Machine Attacks maps set 0 and unload it). */
bool Scale_X1000()
{
	ConVar cv = FindConVar("tf2x1000_enabled");
	return cv != null && cv.BoolValue;
}

/** x1000 health factor, 1.0 without TF2x1000. */
float Scale_X1000Health()
{
	return g_bScaleX1000 ? g_cvScaleX1000Health.FloatValue : 1.0;
}

/** x1000 damage factor, 1.0 without TF2x1000. */
float Scale_X1000Damage()
{
	return g_bScaleX1000 ? g_cvScaleX1000Damage.FloatValue : 1.0;
}

/** Health multiplier for `defenders` humans: under 6 takes off, over 6 adds, never under 0.25; times x1000. */
float Scale_Health(int defenders)
{
	if (defenders <= 0)
	{
		return 1.0;
	}
	if (defenders < SCALE_BASE)
	{
		return Scale_Cut(defenders, g_cvScaleHealth.FloatValue) * Scale_X1000Health();
	}
	return (1.0 + (defenders - SCALE_BASE) * g_cvScaleExtra.FloatValue / 100.0) * Scale_X1000Health();
}

/** Damage multiplier for `defenders` humans: under 6 takes off, never under 0.25; times x1000. */
float Scale_Damage(int defenders)
{
	if (defenders <= 0)
	{
		return 1.0;
	}
	return Scale_Cut(defenders, g_cvScaleDamage.FloatValue) * Scale_X1000Damage();
}

/** The most robots alive at once for `defenders` humans, -1 without tf_mvm_max_invaders. */
static int Scale_AliveFor(int defenders)
{
	if (g_cvMaxInvaders == null || g_iScaleAliveBase <= 0)
	{
		return -1;
	}
	if (defenders <= 0 || defenders >= SCALE_BASE)
	{
		return g_iScaleAliveBase;
	}
	return Scale_AliveCap(g_iScaleAliveBase, defenders, g_cvScaleAlive.FloatValue, Scale_PopLeast());
}

/** tf_mvm_max_invaders now (22 in TF2), 0 without it. */
int Scale_AliveNow()
{
	return g_cvMaxInvaders == null ? 0 : g_cvMaxInvaders.IntValue;
}

static void Scale_SetAlive(int cap)
{
	if (g_cvMaxInvaders == null || cap <= 0)
	{
		return;
	}
	g_iScaleAliveCap = cap;
	if (g_cvMaxInvaders.IntValue != cap)
	{
		g_bScaleSelf = true;
		g_cvMaxInvaders.IntValue = cap;
		g_bScaleSelf = false;
	}
}

/**
 * One more than the biggest SpawnCount in the mission's popfile: TF2 spawns a group only when all
 * of it fits under tf_mvm_max_invaders. A big number (no cut) when the popfile cannot be read.
 */
static int Scale_PopLeast()
{
	int resource = Mvm_ObjectiveResource();
	if (resource == -1)
	{
		return 1000;
	}
	char path[PLATFORM_MAX_PATH];
	GetEntPropString(resource, Prop_Send, "m_iszMvMPopfileName", path, sizeof(path));
	if (path[0] == '\0')
	{
		return 1000;
	}
	if (StrEqual(path, g_sScalePop))
	{
		return g_iScalePopLeast;
	}
	strcopy(g_sScalePop, sizeof(g_sScalePop), path);
	File file = OpenFile(path, "r", true, NULL_STRING);
	if (file == null)
	{
		g_iScalePopLeast = 1000;
		LogMessage("MvM scale: cannot read %s, robots alive at once stay at the server's limit", path);
		return g_iScalePopLeast;
	}
	int most = 0;
	char line[256];
	while (file.ReadLine(line, sizeof(line)))
	{
		int count = Scale_SpawnCountOf(line);
		if (count > most)
		{
			most = count;
		}
	}
	delete file;
	g_iScalePopLeast = most + 1;
	return g_iScalePopLeast;
}

/** Set TF2's population multipliers and robot limit for the defenders now in game (TF2's own when off). */
void Scale_Update()
{
	ConVar health = FindConVar("tf_populator_health_multiplier");
	ConVar damage = FindConVar("tf_populator_damage_multiplier");
	if (health == null || damage == null)
	{
		return;
	}
	int defenders = Scale_Active() ? Scale_Defenders() : 0;
	bool x1000 = Scale_X1000();
	int alive = Scale_AliveFor(defenders);
	if (defenders == g_iScaleDefenders && x1000 == g_bScaleX1000 && alive == g_iScaleAliveCap)
	{
		return;
	}
	g_iScaleDefenders = defenders;
	g_bScaleX1000 = x1000;
	health.FloatValue = Scale_Health(defenders);
	damage.FloatValue = Scale_Damage(defenders);
	Scale_SetAlive(alive);
	// The robots per wave follow defenders who join mid-wave too (only up).
	Scale_WaveDefenders(defenders);
	if (defenders > 0)
	{
		LogMessage("MvM scale: %d defenders, robot health x%.2f, damage x%.2f, %d%% of the plain robots per wave, at most %d alive at once (server %d) (x1000 factor health x%.2f, damage x%.2f)", defenders, health.FloatValue, damage.FloatValue, Scale_KeepPercent(defenders, g_cvScaleCount.FloatValue), Scale_AliveNow(), g_iScaleAliveBase, Scale_X1000Health(), Scale_X1000Damage());
	}
}

/** A map change or unload leaves TF2's defaults behind. */
void Scale_Reset()
{
	g_iScaleDefenders = -1;
	Scale_EndWave();
	ConVar health = FindConVar("tf_populator_health_multiplier");
	ConVar damage = FindConVar("tf_populator_damage_multiplier");
	if (health != null)
	{
		health.FloatValue = 1.0;
	}
	if (damage != null)
	{
		damage.FloatValue = 1.0;
	}
	if (g_iScaleAliveCap != -1 && g_iScaleAliveBase > 0)
	{
		Scale_SetAlive(g_iScaleAliveBase);
	}
	g_iScaleAliveCap = -1;
	g_sScalePop[0] = '\0';
}

/**
 * At a wave start: plan the cut and say it. "Robots at 70% health and 70% damage, 28 of 40 robots
 * this wave, at most 16 at once, for 3 defenders." With x1000 "(x1000: health x8, damage x1.5
 * included)" follows. 6 defenders or more keep the old line (more health only).
 */
void Scale_Announce()
{
	Scale_Update();
	Scale_StartWave(false);
}
