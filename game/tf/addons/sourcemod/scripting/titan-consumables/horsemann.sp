// titan-consumables: the Horsemann Egg (titantf/titan#1049). Summons the
// Horseless Headless Horsemann (stock headless_hatman) where the player aims,
// with the health scaling of the other boss eggs (world.sp) and the same
// damage cap. One at a time per server, then a cooldown; he leaves after
// HORSEMANN_LIFETIME seconds. He walks on the map's navigation mesh, so a map
// without one refuses the egg. Normal modes only (Slots_ModeAllows).

#define HORSEMANN_BASEHEALTH 3000
#define HORSEMANN_HEALTH_PER_PLAYER 200
#define HORSEMANN_LIFETIME 180.0
#define HORSEMANN_COOLDOWN 300.0
#define HORSEMANN_MODEL "models/bots/headless_hatman.mdl"
#define HORSEMANN_AXE "models/weapons/c_models/c_bigaxe/c_bigaxe.mdl"

static int s_iHorsemann = INVALID_ENT_REFERENCE;
static float s_fHorsemannAt;

/** Runs on every map start (Globals_OnMapStart). */
void Horsemann_Precache()
{
	static const char sounds[][] = {
		"Halloween.HeadlessBossAlert", "Halloween.HeadlessBossAttack", "Halloween.HeadlessBossAxeHitFlesh",
		"Halloween.HeadlessBossAxeHitWorld", "Halloween.HeadlessBossBoo", "Halloween.HeadlessBossDeath",
		"Halloween.HeadlessBossDying", "Halloween.HeadlessBossFootfalls", "Halloween.HeadlessBossLaugh",
		"Halloween.HeadlessBossPain", "Halloween.HeadlessBossSpawn", "Halloween.HeadlessBossSpawnRumble"
	};
	s_iHorsemann = INVALID_ENT_REFERENCE;
	s_fHorsemannAt = 0.0;
	PrecacheModel(HORSEMANN_MODEL, true);
	PrecacheModel(HORSEMANN_AXE, true);
	for (int i = 0; i < sizeof(sounds); i++)
	{
		PrecacheScriptSound(sounds[i]);
	}
}

static bool Horsemann_HasNav()
{
	char map[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	Format(path, sizeof(path), "maps/%s.nav", map);
	return FileExists(path, true);
}

static bool Horsemann_IsOut()
{
	int boss = EntRefToEntIndex(s_iHorsemann);
	return boss > MaxClients && IsValidEntity(boss);
}

static int Horsemann_CooldownLeft()
{
	if (s_fHorsemannAt <= 0.0)
	{
		return 0;
	}
	float left = s_fHorsemannAt + HORSEMANN_COOLDOWN - GetEngineTime();
	return left > 0.0 ? RoundToCeil(left) : 0;
}

/** Refusals before the consume: the egg is not spent. */
bool Horsemann_CheckUsable(int client)
{
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this.");
	}
	else if (!Horsemann_HasNav())
	{
		Titan_PrintPlain(client, "\x07FF4040The Horsemann cannot walk on this map. The item was not consumed.");
	}
	else if (Horsemann_IsOut())
	{
		Titan_PrintPlain(client, "\x07FF4040The Horseless Headless Horsemann is already out. The item was not consumed.");
	}
	else if (Horsemann_CooldownLeft() > 0)
	{
		Titan_PrintPlain(client, "\x07FF4040The Horsemann rests for %d more seconds. The item was not consumed.", Horsemann_CooldownLeft());
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: summon him where the player aims. False = refund. */
bool Horsemann_Apply(int client)
{
	float pos[3];
	if (!IsPlayerAlive(client) || Horsemann_IsOut() || Horsemann_CooldownLeft() > 0)
	{
		return false;
	}
	if (!Cons_AimPoint(client, pos) || !Cons_CanSpawnEntity(client))
	{
		Titan_PrintToChat(client, "This is not a valid spawn point.");
		return false;
	}
	int boss = CreateEntityByName("headless_hatman");
	if (boss == -1)
	{
		return false;
	}
	TeleportEntity(boss, pos, NULL_VECTOR, NULL_VECTOR);
	DispatchSpawn(boss);
	int health = HORSEMANN_BASEHEALTH + Titan_CountPlayers() * HORSEMANN_HEALTH_PER_PLAYER;
	health += RoundFloat(float(health) * World_HealthMultiplierBonus());
	SetEntProp(boss, Prop_Data, "m_iHealth", health);
	SetEntProp(boss, Prop_Data, "m_iMaxHealth", health);
	SDKHook(boss, SDKHook_OnTakeDamage, World_OnBossDamage);
	s_iHorsemann = EntIndexToEntRef(boss);
	s_fHorsemannAt = GetEngineTime();
	Cons_Particle(pos, "halloween_boss_summon", 5.0);
	EmitGameSoundToAll("Halloween.HeadlessBossSpawnRumble");
	CreateTimer(HORSEMANN_LIFETIME, Timer_HorsemannLeaves, s_iHorsemann, TIMER_FLAG_NO_MAPCHANGE);

	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s summoned the \x07FF8000Horseless Headless Horsemann\x01!", name);
	PrintCenterTextAll("The Horseless Headless Horsemann has risen!");
	LogMessage("Horsemann Egg: %L summoned the Horsemann at %.0f %.0f %.0f with %d health", client, pos[0], pos[1], pos[2], health);
	return true;
}

public Action Timer_HorsemannLeaves(Handle timer, int ref)
{
	int boss = EntRefToEntIndex(ref);
	if (boss <= MaxClients || !IsValidEntity(boss))
	{
		return Plugin_Stop; // he was killed
	}
	float pos[3];
	GetEntPropVector(boss, Prop_Send, "m_vecOrigin", pos);
	Cons_Particle(pos, "ghost_appearation", 3.0);
	EmitGameSoundToAll("Halloween.HeadlessBossBoo", SOUND_FROM_WORLD, SND_NOFLAGS, -1, pos);
	RemoveEntity(boss);
	Titan_PrintPlainAll("The \x07FF8000Horseless Headless Horsemann\x01 has gone back to the underworld.");
	LogMessage("Horsemann Egg: the Horsemann left after %.0f seconds", HORSEMANN_LIFETIME);
	return Plugin_Stop;
}
