// titan-seasonal: fireworks, the old MvM victory fireworks
// (Plugins/_inactive/fireworks_mvm.sp, fired on mvm_mission_complete) brought
// back for two shows that share this code:
//   - the New Year (titantf/titan#1243, newyear.sp): over the whole play area
//     under the sky until the given time;
//   - an MvM mission won (titantf/titan#1328, victory.sp, and its test command
//     sm_fireworks_test): a short, capped show around the RED team only.
// Every 0.3 to 0.8 s a few flare shells go up from the ground and burst into a
// stock particle.
//
// Changed from the old plugin: no custom sounds to download (stock flare
// launch and detonator sounds instead of sound/fireworks/*.mp3), no particle
// list or per-map position file (a fixed list of stock effects; sky.sp's play
// area for the New Year, the living RED players or RED's spawn for a victory),
// and the shells pass through everything (noclip, not solid), so they never
// hit a player, a building or the sky.
//
// Crash safety (both shows): every shell and particle is tracked by entity
// reference and removed by its own timer; at most FW_MAX_LIVE of them are alive
// at once (a victory: VICTORY_MAX_LIVE, and VICTORY_MAX_BURSTS in all); each
// salvo first counts the edicts and launches nothing past FW_EDICT_CEILING (or
// the engine limit less TITAN_ENTITY_RESERVE, the lower), and every entity is
// checked again (Titan_CanSpawnEntity). A victory show stops, its entities
// removed, on a round restart or a failed wave; timers never outlive the map.

#define FW_FLARE_CLASS     "tf_projectile_flare"
#define FW_SPEED           1100.0
#define FW_MAX_SHELLS      12      // New Year: shells in the air at once
#define FW_MAX_LIVE        48      // any show: shells and burst particles alive at once
#define FW_PER_FIREWORK    3       // a shell, then its burst and its glow
#define FW_EDICT_CEILING   1800    // no new firework with more edicts than this in use
#define FW_BURST_LIFE      3.0
#define FW_GLOW_LIFE       0.5
#define FW_SOUND_LAUNCH    "weapons/flare_detonator_launch.wav"
#define FW_SOUND_BURST     "weapons/flare_detonator_explode.wav"

#define VICTORY_SECONDS    12      // a victory show lasts this long at most
#define VICTORY_MAX_BURSTS 24      // and launches this many fireworks at most
#define VICTORY_MAX_SHELLS 4
#define VICTORY_MAX_LIVE   15
#define VICTORY_HEAR       3000.0  // its sounds go to players this close only

static const char g_sFireworkBursts[][] =
{
	"utaunt_firework_teamcolor_red",
	"utaunt_firework_teamcolor_blue",
	"ExplosionCore_MidAir_Flare",
	"bday_confetti",
	"achieved"
};

static int s_iFwUntil;      // unix time the fireworks stop (0 = off)
static int s_iFwShells;     // shells up right now
static int s_iFwLaunched;   // shells launched by this show
static int s_iFwSkipped;    // fireworks this show left out for edicts, the cap or no spot
static Handle s_hFwTimer;
static int s_iFwLive[FW_MAX_LIVE] = { INVALID_ENT_REFERENCE, ... }; // every shell and particle up, by reference

// The running show: the New Year's (over the play area) or a victory's (near RED).
static bool s_bFwNearRed;
static int s_iFwLimit;      // fireworks in all (0 = no limit)
static int s_iFwMaxShells;
static int s_iFwMaxLive;
static char s_sFwLabel[32]; // a victory show in the log: "mission won" or "test"

void Fireworks_OnMapStart()
{
	s_iFwUntil = 0;
	s_iFwShells = 0;
	s_hFwTimer = null; // TIMER_FLAG_NO_MAPCHANGE ended it
	for (int i = 0; i < FW_MAX_LIVE; i++)
	{
		s_iFwLive[i] = INVALID_ENT_REFERENCE; // the old map's entities are gone
	}
	PrecacheSound(FW_SOUND_LAUNCH);
	PrecacheSound(FW_SOUND_BURST);
	for (int i = 0; i < sizeof(g_sFireworkBursts); i++)
	{
		Titan_PrecacheParticle(g_sFireworkBursts[i]);
	}
	Titan_PrecacheParticle("lowV_impactglow");
}

/** Shells launched by the last (or current) show. */
int Fireworks_Launched()
{
	return s_iFwLaunched;
}

/** New Year fireworks over the play area until unix time `until` (a running show is extended). */
void Fireworks_Start(int until)
{
	if (s_iFwUntil != 0 && s_bFwNearRed)
	{
		Fireworks_LogDone("taken over by the New Year fireworks");
	}
	if (s_iFwUntil == 0 || s_bFwNearRed)
	{
		s_iFwLaunched = 0;
		s_iFwSkipped = 0;
	}
	s_bFwNearRed = false;
	s_iFwLimit = 0;
	s_iFwMaxShells = FW_MAX_SHELLS;
	s_iFwMaxLive = FW_MAX_LIVE;
	Fireworks_Run(until);
}

/** Edicts in use now, counting the ones freed in the last second (Titan_LockedEdicts). */
static int Fireworks_EdictsUsed()
{
	return Titan_GetEntityCount() + Titan_LockedEdicts();
}

/** The most edicts in use that still lets a firework go up. */
static int Fireworks_EdictLimit()
{
	int limit = GetMaxEntities() - TITAN_ENTITY_RESERVE;
	return limit < FW_EDICT_CEILING ? limit : FW_EDICT_CEILING;
}

/**
 * A capped victory show around the RED team (titantf/titan#1328), logged as
 * `label` ("mission won", "test") with what started it in `source` (the
 * event, the relay or the admin). False, with the reason in `why` and in the
 * log, when it is left out for safety.
 */
bool Fireworks_StartNearRed(const char[] label, const char[] source, char[] why, int whyLen)
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	int used = Fireworks_EdictsUsed();
	int limit = Fireworks_EdictLimit();
	float pos[3], burstZ;
	if (s_iFwUntil != 0)
	{
		strcopy(why, whyLen, "another fireworks show is running");
	}
	else if (used > limit)
	{
		Format(why, whyLen, "%d edicts in use, limit %d", used, limit);
	}
	else if (!Victory_LaunchSpot(pos, burstZ))
	{
		strcopy(why, whyLen, "no RED player or RED spawn with room to fire from");
	}
	else
	{
		why[0] = '\0';
	}
	if (why[0] != '\0')
	{
		LogMessage("fireworks: skipped for safety on %s (%s, %s): %s", map, label, source, why);
		return false;
	}
	strcopy(s_sFwLabel, sizeof(s_sFwLabel), label);
	s_bFwNearRed = true;
	s_iFwLaunched = 0;
	s_iFwSkipped = 0;
	s_iFwLimit = VICTORY_MAX_BURSTS;
	s_iFwMaxShells = VICTORY_MAX_SHELLS;
	s_iFwMaxLive = VICTORY_MAX_LIVE;
	LogMessage("fireworks: %s on %s (%s), show started near RED: up to %d bursts in %d s, at most %d entities alive, %d edicts in use (limit %d)",
		label, map, source, VICTORY_MAX_BURSTS, VICTORY_SECONDS, VICTORY_MAX_LIVE, used, limit);
	Fireworks_Run(GetTime() + VICTORY_SECONDS);
	return true;
}

static void Fireworks_Run(int until)
{
	s_iFwUntil = until;
	if (s_hFwTimer == null)
	{
		s_hFwTimer = CreateTimer(GetRandomFloat(0.05, 0.3), Timer_Fireworks, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** Ends the show; with `clear` its shells and particles go at once (a round restart). */
void Fireworks_Stop(bool clear = false, const char[] why = "")
{
	if (s_iFwUntil != 0 && s_bFwNearRed)
	{
		if (why[0] == '\0')
		{
			Fireworks_LogDone("stopped");
		}
		else
		{
			Fireworks_LogDone(why);
		}
	}
	s_iFwUntil = 0;
	if (!clear)
	{
		return;
	}
	for (int i = 0; i < FW_MAX_LIVE; i++)
	{
		Fireworks_Remove(s_iFwLive[i]);
	}
}

/** A round restart or a failed wave: a victory show ends and its entities go (a New Year show runs on). */
void Fireworks_StopNearRed(const char[] why)
{
	if (s_bFwNearRed)
	{
		Fireworks_Stop(true, why);
	}
}

/** The victory show's closing log line. */
static void Fireworks_LogDone(const char[] how)
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	LogMessage("fireworks: %s on %s, %d bursts (cap %d), %d left out for safety, %s",
		s_sFwLabel, map, s_iFwLaunched, s_iFwLimit, s_iFwSkipped, how);
}

public Action Timer_Fireworks(Handle timer)
{
	s_hFwTimer = null;
	bool capped = s_iFwLimit > 0 && s_iFwLaunched >= s_iFwLimit;
	if (s_iFwUntil == 0 || GetTime() >= s_iFwUntil || capped)
	{
		if (s_iFwUntil != 0 && s_bFwNearRed && capped)
		{
			Fireworks_LogDone("done (cap reached)");
		}
		else if (s_iFwUntil != 0 && s_bFwNearRed)
		{
			Fireworks_LogDone("done");
		}
		s_iFwUntil = 0;
		return Plugin_Stop;
	}
	int salvo = s_bFwNearRed ? GetRandomInt(1, 2) : GetRandomInt(1, 4);
	int used = Fireworks_EdictsUsed();
	int limit = Fireworks_EdictLimit();
	for (int i = 0; i < salvo; i++)
	{
		if (s_iFwLimit > 0 && s_iFwLaunched >= s_iFwLimit)
		{
			break;
		}
		if (s_iFwShells >= s_iFwMaxShells)
		{
			break; // the air is full: the next salvo
		}
		if (used + FW_PER_FIREWORK > limit || !Fireworks_Launch())
		{
			s_iFwSkipped++;
			continue;
		}
		used += FW_PER_FIREWORK;
	}
	s_hFwTimer = CreateTimer(s_bFwNearRed ? GetRandomFloat(0.35, 0.8) : GetRandomFloat(0.3, 0.7), Timer_Fireworks, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Stop;
}

/** Entities of the show alive now (removed or cleaned-up ones free their slot). */
static int Fireworks_LiveCount()
{
	int live = 0;
	for (int i = 0; i < FW_MAX_LIVE; i++)
	{
		if (s_iFwLive[i] != INVALID_ENT_REFERENCE && EntRefToEntIndex(s_iFwLive[i]) != INVALID_ENT_REFERENCE)
		{
			live++;
		}
	}
	return live;
}

/** Keeps `entity` on the live list; false (and the entity removed) when the list is full. */
static bool Fireworks_Track(int entity)
{
	int ref = EntIndexToEntRef(entity);
	int live = 0;
	int slot = -1;
	for (int i = 0; i < FW_MAX_LIVE; i++)
	{
		if (s_iFwLive[i] != INVALID_ENT_REFERENCE && EntRefToEntIndex(s_iFwLive[i]) != INVALID_ENT_REFERENCE)
		{
			live++;
		}
		else if (slot == -1)
		{
			slot = i;
		}
	}
	if (slot == -1 || live >= s_iFwMaxLive)
	{
		RemoveEntity(entity);
		return false;
	}
	s_iFwLive[slot] = ref;
	return true;
}

/** Removes a show entity by reference (gone already: nothing to do) and frees its slot. */
static void Fireworks_Remove(int ref)
{
	if (ref == INVALID_ENT_REFERENCE)
	{
		return;
	}
	for (int i = 0; i < FW_MAX_LIVE; i++)
	{
		if (s_iFwLive[i] == ref)
		{
			s_iFwLive[i] = INVALID_ENT_REFERENCE;
		}
	}
	int entity = EntRefToEntIndex(ref);
	if (entity != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(entity);
	}
}

/** One shell from the ground, up to a random height; false when it could not go up. */
static bool Fireworks_Launch()
{
	// Room for the shell and, later, its burst and glow, under the show's cap.
	if (Fireworks_LiveCount() + s_iFwShells * (FW_PER_FIREWORK - 1) + FW_PER_FIREWORK > s_iFwMaxLive)
	{
		return false;
	}
	float pos[3], burstZ;
	bool spot = s_bFwNearRed ? Victory_LaunchSpot(pos, burstZ) : Sky_LaunchSpot(pos, burstZ);
	if (!spot || !Titan_CanSpawnEntity())
	{
		return false;
	}
	int shell = CreateEntityByName(FW_FLARE_CLASS);
	if (shell <= MaxClients || !IsValidEntity(shell))
	{
		return false; // refused near the edict limit (titan-server edicts.sp)
	}
	if (!Fireworks_Track(shell))
	{
		return false;
	}
	SetEntProp(shell, Prop_Send, "m_iTeamNum", GetRandomInt(2, 3)); // red or blue trail
	DispatchSpawn(shell);
	SetEntityMoveType(shell, MOVETYPE_NOCLIP);
	SetEntProp(shell, Prop_Send, "m_nSolidType", 0);   // SOLID_NONE: touches nothing
	SetEntProp(shell, Prop_Send, "m_usSolidFlags", 4); // FSOLID_NOT_SOLID
	SetEntProp(shell, Prop_Send, "m_CollisionGroup", 1); // COLLISION_GROUP_DEBRIS
	float angles[3] = { -90.0, 0.0, 0.0 };
	float velocity[3] = { 0.0, 0.0, FW_SPEED };
	TeleportEntity(shell, pos, angles, velocity);
	float top = GetRandomFloat(pos[2] + (burstZ - pos[2]) * 0.55, burstZ);
	float flight = (top - pos[2]) / FW_SPEED;
	flight = flight < 0.3 ? 0.3 : (flight > 2.5 ? 2.5 : flight);
	Fireworks_Sound(FW_SOUND_LAUNCH, SNDLEVEL_SCREAMING, 0.6, GetRandomInt(90, 110), pos);
	s_iFwShells++;
	s_iFwLaunched++;
	CreateTimer(flight, Timer_FireworkBurst, EntIndexToEntRef(shell), TIMER_FLAG_NO_MAPCHANGE);
	return true;
}

/** The shell bursts: a random stock effect, a glow and the bang. */
public Action Timer_FireworkBurst(Handle timer, int ref)
{
	if (s_iFwShells > 0)
	{
		s_iFwShells--;
	}
	int shell = EntRefToEntIndex(ref);
	if (shell == INVALID_ENT_REFERENCE)
	{
		return Plugin_Stop; // removed by a round restart or Fireworks_Stop
	}
	float pos[3];
	GetEntPropVector(shell, Prop_Data, "m_vecAbsOrigin", pos);
	Fireworks_Remove(ref);
	Fireworks_Particle(g_sFireworkBursts[GetRandomInt(0, sizeof(g_sFireworkBursts) - 1)], pos, FW_BURST_LIFE);
	Fireworks_Particle("lowV_impactglow", pos, FW_GLOW_LIFE);
	Fireworks_Sound(FW_SOUND_BURST, SNDLEVEL_GUNFIRE, 1.0, GetRandomInt(85, 115), pos);
	return Plugin_Stop;
}

/** A tracked particle, removed by its own timer after `life` seconds. */
static void Fireworks_Particle(const char[] effect, const float pos[3], float life)
{
	int particle = Titan_CreateParticleAt(effect, pos);
	if (particle == -1 || !Fireworks_Track(particle))
	{
		return;
	}
	CreateTimer(life, Timer_FireworkFade, EntIndexToEntRef(particle), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_FireworkFade(Handle timer, int ref)
{
	Fireworks_Remove(ref);
	return Plugin_Stop;
}

/** New Year: heard over the whole map, as before. A victory: only by the players near it. */
static void Fireworks_Sound(const char[] sample, int level, float volume, int pitch, const float pos[3])
{
	if (!s_bFwNearRed)
	{
		EmitSoundToAll(sample, SOUND_FROM_WORLD, SNDCHAN_AUTO, level, SND_NOFLAGS, volume, pitch, _, pos);
		return;
	}
	int clients[MAXPLAYERS];
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || IsFakeClient(client))
		{
			continue;
		}
		float eye[3];
		GetClientEyePosition(client, eye);
		if (GetVectorDistance(eye, pos) <= VICTORY_HEAR)
		{
			clients[count++] = client;
		}
	}
	if (count > 0)
	{
		EmitSound(clients, count, sample, SOUND_FROM_WORLD, SNDCHAN_AUTO, level, SND_NOFLAGS, volume, pitch, _, pos);
	}
}
