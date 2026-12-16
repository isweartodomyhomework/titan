// titan-consumables: the nuke (legacy consumable/nuke.sp).
//
// The legacy nuke detonated an ownerless tf_generic_bomb and hurt everyone in
// range with self-inflicted radiation, so every death was "suicide with world"
// (never credited) and on x1000 the
// blast was soaked by blast immunity and the 25000 health bonus. Here every
// hit is SDKHooks_TakeDamage(victim, nuke, launcher): the launcher is the
// attacker, the nuke entity the inflictor, the damage is not blast (no blast
// resistance applies) and is sized to the victim's health. Like any TF2
// weapon it spares the launcher, and teammates unless mp_friendlyfire is on;
// an ubercharge still blocks it. The kill feed shows NUKE_KILLICON.

#define SOUND_NUKE_LAUNCH "misc/doomsday_missile_launch.wav"
#define SOUND_NUKE_EXPLODE "misc/doomsday_missile_explosion.wav"
#define NUKE_DELAY 6.1
#define NUKE_RADIUS 1200.0
#define NUKE_RADIATION_TICK 0.2
#define NUKE_RADIATION_TICKS 18
#define NUKE_RADIATION_DAMAGE 10.0
#define NUKE_MIN_DAMAGE 1000000.0
#define NUKE_KILLICON "ullapool_caber_explosion"
#define NUKE_LOG_NAME "nuke"
#define NUKE_TARGETNAME "titan_nuke"
#define NUKE_DAMAGE_TYPE (DMG_GENERIC | DMG_ALWAYSGIB | DMG_PREVENT_PHYSICS_FORCE)
#define NUKE_RADIATION_TYPE (DMG_RADIATION | DMG_PREVENT_PHYSICS_FORCE)

// What the blast hits besides players: buildings and the map's non-player enemies.
static const char s_sNukeTargets[][] = {
	"obj_sentrygun", "obj_dispenser", "obj_teleporter",
	"tank_boss", "headless_hatman", "eyeball_boss", "merasmus", "tf_zombie"
};

static ConVar s_cvFriendlyFire;

void Nuke_Init()
{
	s_cvFriendlyFire = FindConVar("mp_friendlyfire");
	HookEvent("player_death", Nuke_OnPlayerDeathPre, EventHookMode_Pre);
}

void Nuke_Precache()
{
	PrecacheSound(SOUND_NUKE_LAUNCH, true);
	PrecacheSound(SOUND_NUKE_EXPLODE, true);
}

/** Mark the aimed point, detonate 6.1 s later, radiation for 3.6 s (legacy nuke.sp). */
bool World_Nuke(int client)
{
	float pos[3];
	if (!Cons_AimPoint(client, pos))
	{
		Titan_PrintToChat(client, "This is not a valid spawn point.");
		return false;
	}
	Nuke_Launch(client, pos);
	return true;
}

/** Launch a nuke of `client` at `pos` (also the live-test entry point). */
void Nuke_Launch(int client, const float pos[3])
{
	PrintCenterTextAll("%N has launched a nuke", client);
	World_Shaker(pos, "16", "20");
	EmitSoundToAll(SOUND_NUKE_LAUNCH);
	Cons_Particle(pos, "ping_circle", 5.0);
	Cons_Particle(pos, "smoke_marker", 5.0);
	DataPack pack;
	CreateDataTimer(NUKE_DELAY, Timer_NukeHits, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteFloat(pos[0]);
	pack.WriteFloat(pos[1]);
	pack.WriteFloat(pos[2]);
	pack.WriteCell(GetClientUserId(client));
	pack.WriteCell(GetClientTeam(client));
}

/** The inflictor of every nuke hit: an inert tf_generic_bomb owned by the launcher. */
static int Nuke_CreateInflictor(const float pos[3], int attacker, int team)
{
	int nuke = CreateEntityByName("tf_generic_bomb");
	if (nuke == -1)
	{
		return -1;
	}
	DispatchKeyValueVector(nuke, "origin", pos);
	DispatchKeyValue(nuke, "health", "1");
	DispatchKeyValue(nuke, "targetname", NUKE_TARGETNAME);
	DispatchSpawn(nuke);
	SetEntProp(nuke, Prop_Data, "m_takedamage", 0);
	SetEntProp(nuke, Prop_Send, "m_iTeamNum", team);
	if (attacker > 0)
	{
		SetEntPropEnt(nuke, Prop_Send, "m_hOwnerEntity", attacker);
	}
	Cons_KillLater(nuke, NUKE_RADIATION_TICK * float(NUKE_RADIATION_TICKS) + 2.0);
	return nuke;
}

/** True when the nuke of `team` (launched by `attacker`) may hurt `victim`. */
static bool Nuke_CanHit(int victim, int attacker, int team)
{
	if (victim == attacker)
	{
		return false;
	}
	int victimTeam = GetEntProp(victim, Prop_Send, "m_iTeamNum");
	return victimTeam != team || (s_cvFriendlyFire != null && s_cvFriendlyFire.BoolValue);
}

/** Hit every player, building and boss of another team within the radius. */
static int Nuke_Blast(const float pos[3], int nuke, int attacker, int team, bool radiation)
{
	int hits = 0;
	float target[3];
	int inflictor = nuke != -1 ? nuke : 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || !IsPlayerAlive(i) || !Nuke_CanHit(i, attacker, team))
		{
			continue;
		}
		GetClientAbsOrigin(i, target);
		if (GetVectorDistance(pos, target) > NUKE_RADIUS)
		{
			continue;
		}
		if (radiation)
		{
			SDKHooks_TakeDamage(i, inflictor, attacker, NUKE_RADIATION_DAMAGE, NUKE_RADIATION_TYPE, _, _, pos);
		}
		else
		{
			float damage = float(GetClientHealth(i)) * 10.0;
			SDKHooks_TakeDamage(i, inflictor, attacker, damage > NUKE_MIN_DAMAGE ? damage : NUKE_MIN_DAMAGE,
				NUKE_DAMAGE_TYPE, _, _, pos);
		}
		hits++;
	}
	if (!radiation)
	{
		for (int i = 0; i < sizeof(s_sNukeTargets); i++)
		{
			hits += Nuke_BlastEntities(pos, inflictor, attacker, team, s_sNukeTargets[i]);
		}
	}
	return hits;
}

static int Nuke_BlastEntities(const float pos[3], int inflictor, int attacker, int team, const char[] classname)
{
	int hits = 0;
	float target[3];
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, classname)) != -1)
	{
		bool friendly = GetEntProp(entity, Prop_Send, "m_iTeamNum") == team;
		if (friendly && !(s_cvFriendlyFire != null && s_cvFriendlyFire.BoolValue))
		{
			continue;
		}
		GetEntPropVector(entity, Prop_Send, "m_vecOrigin", target);
		if (GetVectorDistance(pos, target) <= NUKE_RADIUS)
		{
			SDKHooks_TakeDamage(entity, inflictor, attacker, NUKE_MIN_DAMAGE, NUKE_DAMAGE_TYPE, _, _, pos);
			hits++;
		}
	}
	return hits;
}

public Action Timer_NukeHits(Handle timer, DataPack pack)
{
	pack.Reset();
	float pos[3], flash[3], column[3];
	pos[0] = pack.ReadFloat();
	pos[1] = pack.ReadFloat();
	pos[2] = pack.ReadFloat();
	int userid = pack.ReadCell();
	int team = pack.ReadCell();
	int attacker = GetClientOfUserId(userid); // 0 when the launcher left: the world is credited
	flash = pos;
	column = pos;
	pos[2] += 6.0;
	flash[2] += 236.0;
	column[2] += 1652.0;

	EmitSoundToAll(SOUND_NUKE_EXPLODE);
	Cons_Particle(pos, "base_destroyed_smoke_doomsday", 30.0);
	Cons_Particle(flash, "flash_doomsday", 10.0);
	Cons_Particle(column, "dooms_nuke_collumn", 30.0);
	World_Shaker(pos, "50", "50");

	int nuke = Nuke_CreateInflictor(pos, attacker, team);
	Nuke_Blast(pos, nuke, attacker, team, false);

	DataPack radiation;
	CreateDataTimer(NUKE_RADIATION_TICK, Timer_NukeRadiation, radiation, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	radiation.WriteFloat(pos[0]);
	radiation.WriteFloat(pos[1]);
	radiation.WriteFloat(pos[2]);
	radiation.WriteCell(userid);
	radiation.WriteCell(team);
	radiation.WriteCell(nuke != -1 ? EntIndexToEntRef(nuke) : INVALID_ENT_REFERENCE);
	radiation.WriteCell(NUKE_RADIATION_TICKS);
	return Plugin_Stop;
}

public Action Timer_NukeRadiation(Handle timer, DataPack pack)
{
	pack.Reset();
	float pos[3];
	pos[0] = pack.ReadFloat();
	pos[1] = pack.ReadFloat();
	pos[2] = pack.ReadFloat();
	int attacker = GetClientOfUserId(pack.ReadCell());
	int team = pack.ReadCell();
	int nuke = EntRefToEntIndex(pack.ReadCell());
	DataPackPos repeatsAt = pack.Position;
	int repeats = pack.ReadCell();
	if (repeats <= 0)
	{
		return Plugin_Stop;
	}
	Nuke_Blast(pos, nuke, attacker, team, true);
	pack.Position = repeatsAt;
	pack.WriteCell(repeats - 1);
	return Plugin_Continue;
}

/** Kill feed: a nuke kill reads "<launcher> [nuke icon] <victim>", logged as "nuke". */
public Action Nuke_OnPlayerDeathPre(Event event, const char[] name, bool dontBroadcast)
{
	int inflictor = event.GetInt("inflictor_entindex");
	if (inflictor <= MaxClients || !IsValidEntity(inflictor))
	{
		return Plugin_Continue;
	}
	char targetname[32];
	GetEntPropString(inflictor, Prop_Data, "m_iName", targetname, sizeof(targetname));
	if (!StrEqual(targetname, NUKE_TARGETNAME))
	{
		return Plugin_Continue;
	}
	event.SetString("weapon", NUKE_KILLICON);
	event.SetString("weapon_logclassname", NUKE_LOG_NAME);
	return Plugin_Changed;
}
