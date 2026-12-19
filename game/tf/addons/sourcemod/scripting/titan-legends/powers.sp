// titan-legends: the legend's power (roster "Power in the fight"), kept simple
// and safe. A 1 s tick drives the timed parts (and refills ammo, updates the
// HUD); every entity a power makes is removed with the legend.
// - sentryNest: two level 3 sentries of the legend's side beside it 3 s in, repaired
//   (+40 every 2 s) while the legend is within 1200 units.
// - rocketJump: every 10 s on the ground, a launch forward and up; landing
//   blasts enemies within 220 units (up to 50 damage, falloff).
// - larper: The Larper, Lecubon's four random modes (Normal, Mad, Death,
//   Tryhard) and his random launcher and banner: titan-legends/larper.sp.
// - arrowVolley: a faster primary (fire rate bonus 0.5), and every 10 s a 4 s
//   volley of mini-crits. Extra arrows are not cloned: arrow entities are not
//   safe to spawn from a plugin.
// - revengeCrits: one sentry; when it falls the legend stores 3 revenge
//   crits (Frontier Justice) or gets 5 s of crits otherwise; rebuilt 20 s later.
// - cloak: every 12 s, 4 s invisible; a spy legend that kills disguises as the
//   victim. Backstabs are the TFBot AI's own (not scripted).
// - kritzkrieg: the legend's robots within 450 units heal 30 a second (up to
//   their max), and every 15 s the legend and those robots get 6 s of crits. A
//   neutral legend (normal server, #862) has no allies: only its own crits.
// A neutral legend's blasts hit both teams; its sentries change sides with it.
// - brawl: every 12 s, 4 s faster and harder to hurt (the Battalion's Backup
//   buff). Crits on a kill are the Killing Gloves of Boxing's own.
// - mimic: each time the legend wakes it borrows one of the powers above that
//   work with any class (The Larper too, without the Soldier weapons), told in chat.

#define POWERS_NEST_HEAL_RANGE 1200.0
#define POWERS_BLAST_RADIUS    220.0
#define POWERS_BLAST_DAMAGE    50.0
#define POWERS_KRITZ_RANGE     450.0
#define POWERS_KRITZ_HEAL      30
#define POWERS_BLAST_SOUND     "weapons/explode3.wav"

static int s_iPower;
static int s_iSentries[3] = { INVALID_ENT_REFERENCE, ... };
static int s_iRebuildTick;
static float s_fJumpedAt;

void Powers_Precache()
{
	PrecacheSound(POWERS_BLAST_SOUND);
	Larper_Precache();
}

void Powers_Start(int client)
{
	Powers_Stop();
	s_iPower = Legends_PowerFromKey(g_Boss.power);
	if (s_iPower == LegendPower_Mimic)
	{
		s_iPower = Legends_MimicPower(GetURandomFloat());
		char title[128], color[8], power[32];
		Legends_Title(g_Boss, title, sizeof(title));
		Legends_TeamColor(g_Boss, color, sizeof(color));
		Legends_PowerName(s_iPower, power, sizeof(power));
		PrintToChatAll("\x07%s%s\x01 borrows a power this time: \x07%s%s\x01!", color, title, color, power);
	}
	g_iBossTicks = 0;
	s_iRebuildTick = 3;
	g_hBossTick = CreateTimer(1.0, Timer_PowerTick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	Signature_Start();
	if (s_iPower == LegendPower_Larper)
	{
		Larper_Start(client);
	}
	if (s_iPower == LegendPower_ArrowVolley && g_bAttrib)
	{
		int primary = GetPlayerWeaponSlot(client, 0);
		if (primary > MaxClients)
		{
			TF2Attrib_SetByDefIndex(primary, 6, 0.5);
		}
	}
}

void Powers_Stop()
{
	delete g_hBossTick;
	Signature_Stop();
	for (int i = 0; i < sizeof(s_iSentries); i++)
	{
		int sentry = EntRefToEntIndex(s_iSentries[i]);
		if (sentry > MaxClients)
		{
			RemoveEntity(sentry);
		}
		s_iSentries[i] = INVALID_ENT_REFERENCE;
	}
	Larper_Stop();
	s_iPower = LegendPower_None;
}

public Action Timer_PowerTick(Handle timer)
{
	int client = g_iBoss;
	if (client == 0 || !IsClientInGame(client) || !IsPlayerAlive(client))
	{
		g_hBossTick = null;
		return Plugin_Stop;
	}
	g_iBossTicks++;
	if (GetClientHealth(client) > 0)
	{
		g_iBossLastHealth = GetClientHealth(client);
	}
	if (g_iBossTicks % 5 == 0)
	{
		Spawn_RefillAmmo(client);
	}
	Spawn_SizeTick(client);
	Scale_Tick(client);
	Neutral_Tick(client);
	switch (s_iPower)
	{
		case LegendPower_SentryNest: Powers_NestTick(client);
		case LegendPower_RocketJump: Powers_JumpTick(client);
		case LegendPower_Larper: Larper_Tick(client);
		case LegendPower_RevengeCrits: Powers_RevengeTick(client);
		case LegendPower_Cloak:
		{
			if (g_iBossTicks % 12 == 0)
			{
				TF2_AddCondition(client, TFCond_Stealthed, 4.0);
			}
		}
		case LegendPower_ArrowVolley:
		{
			if (g_iBossTicks % 10 == 0)
			{
				TF2_AddCondition(client, TFCond_Buffed, 4.0);
			}
		}
		case LegendPower_Kritzkrieg: Powers_KritzTick(client);
		case LegendPower_Brawl:
		{
			if (g_iBossTicks % 12 == 0)
			{
				TF2_AddCondition(client, TFCond_SpeedBuffAlly, 4.0);
				TF2_AddCondition(client, TFCond_DefenseBuffed, 4.0);
			}
		}
	}
	Signature_Tick(client);
	Fight_ShowHud();
	return Plugin_Continue;
}

/* ------------------------------ kritzkrieg ------------------------------- */

static void Powers_KritzTick(int client)
{
	bool pop = g_iBossTicks % 15 == 0;
	if (pop)
	{
		TF2_AddCondition(client, TFCond_Kritzkrieged, 6.0);
	}
	if (!g_bRobotServer)
	{
		return; // a neutral legend has no allies
	}
	float pos[3], target[3];
	GetClientAbsOrigin(client, pos);
	int team = GetClientTeam(client);
	for (int robot = 1; robot <= MaxClients; robot++)
	{
		if (robot == client || !IsClientInGame(robot) || !IsPlayerAlive(robot) || GetClientTeam(robot) != team)
		{
			continue;
		}
		GetClientAbsOrigin(robot, target);
		if (GetVectorDistance(pos, target) > POWERS_KRITZ_RANGE)
		{
			continue;
		}
		int health = GetClientHealth(robot);
		int maxHealth = GetEntProp(robot, Prop_Data, "m_iMaxHealth");
		if (health < maxHealth)
		{
			SetEntityHealth(robot, health + POWERS_KRITZ_HEAL < maxHealth ? health + POWERS_KRITZ_HEAL : maxHealth);
		}
		if (pop)
		{
			TF2_AddCondition(robot, TFCond_Kritzkrieged, 6.0);
		}
	}
}

/* ------------------------------- sentries --------------------------------- */

public bool Powers_TraceIgnorePlayers(int entity, int contentsMask)
{
	return entity == 0 || entity > MaxClients;
}

/** A sentry of the legend's side `sideways` units to the legend's right (left when negative); -1 when blocked. */
static int Powers_BuildSentry(int client, float sideways, int upgrade)
{
	if (!Titan_CanSpawnEntity())
	{
		return -1;
	}
	float origin[3], angles[3], right[3], pos[3];
	GetClientAbsOrigin(client, origin);
	GetClientEyeAngles(client, angles);
	angles[0] = 0.0;
	angles[2] = 0.0;
	GetAngleVectors(angles, NULL_VECTOR, right, NULL_VECTOR);
	origin[2] += 16.0;
	for (int i = 0; i < 3; i++)
	{
		pos[i] = origin[i] + right[i] * sideways;
	}
	float mins[3] = { -24.0, -24.0, 0.0 }, maxs[3] = { 24.0, 24.0, 66.0 };
	TR_TraceHullFilter(origin, pos, mins, maxs, MASK_PLAYERSOLID, Powers_TraceIgnorePlayers);
	if (TR_DidHit())
	{
		return -1;
	}
	int sentry = CreateEntityByName("obj_sentrygun");
	if (sentry <= MaxClients)
	{
		return -1;
	}
	char level[4];
	IntToString(upgrade, level, sizeof(level));
	int team = GetClientTeam(client);
	char teamNum[4];
	IntToString(team, teamNum, sizeof(teamNum));
	DispatchKeyValue(sentry, "TeamNum", teamNum);
	DispatchKeyValue(sentry, "defaultupgrade", level);
	DispatchKeyValue(sentry, "spawnflags", "8"); // infinite ammo
	TeleportEntity(sentry, pos, angles, NULL_VECTOR);
	DispatchSpawn(sentry);
	SetEntProp(sentry, Prop_Send, "m_nSkin", team == 3 ? 1 : 0);
	return EntIndexToEntRef(sentry);
}

/** A neutral legend changed sides (#862): its sentries go with it. */
void Powers_SetSentryTeam(int team)
{
	for (int i = 0; i < sizeof(s_iSentries); i++)
	{
		int sentry = Powers_LiveSentry(i);
		if (sentry <= MaxClients)
		{
			continue;
		}
		SetVariantInt(team);
		AcceptEntityInput(sentry, "SetTeam");
		SetEntProp(sentry, Prop_Send, "m_nSkin", team == 3 ? 1 : 0);
	}
}

static int Powers_LiveSentry(int i)
{
	return EntRefToEntIndex(s_iSentries[i]);
}

static void Powers_NestTick(int client)
{
	if (g_iBossTicks == 3)
	{
		s_iSentries[0] = Powers_BuildSentry(client, 96.0, 2);
		s_iSentries[1] = Powers_BuildSentry(client, -96.0, 2);
		return;
	}
	if (g_iBossTicks % 2 != 0)
	{
		return;
	}
	for (int i = 0; i < 2; i++)
	{
		int sentry = Powers_LiveSentry(i);
		if (sentry > MaxClients && Titan_GetDistance(client, sentry) <= POWERS_NEST_HEAL_RANGE)
		{
			SetVariantInt(40);
			AcceptEntityInput(sentry, "AddHealth");
		}
	}
}

static void Powers_RevengeTick(int client)
{
	if (Powers_LiveSentry(2) <= MaxClients && g_iBossTicks >= s_iRebuildTick)
	{
		s_iSentries[2] = Powers_BuildSentry(client, 96.0, 2);
		// Blocked: try again in 5 s.
		s_iRebuildTick = g_iBossTicks + 5;
	}
}

public void Powers_OnObjectDestroyed(Event event, const char[] name, bool dontBroadcast)
{
	int client = g_iBoss;
	if (client == 0 || s_iPower != LegendPower_RevengeCrits || event.GetInt("index") != Powers_LiveSentry(2))
	{
		return;
	}
	s_iSentries[2] = INVALID_ENT_REFERENCE;
	s_iRebuildTick = g_iBossTicks + 20;
	if (!IsPlayerAlive(client))
	{
		return;
	}
	char classname[64];
	int primary = GetPlayerWeaponSlot(client, 0);
	if (primary > MaxClients && GetEntityClassname(primary, classname, sizeof(classname))
		&& StrEqual(classname, "tf_weapon_sentry_revenge"))
	{
		SetEntProp(client, Prop_Send, "m_iRevengeCrits", GetEntProp(client, Prop_Send, "m_iRevengeCrits") + 3);
	}
	else
	{
		TF2_AddCondition(client, TFCond_Kritzkrieged, 5.0);
	}
}

/* ------------------------------ rocket jump ------------------------------- */

static void Powers_JumpTick(int client)
{
	if (g_iBossTicks % 10 != 0 || !(GetEntityFlags(client) & FL_ONGROUND))
	{
		return;
	}
	float angles[3], fwd[3], velocity[3];
	GetClientEyeAngles(client, angles);
	angles[0] = 0.0;
	GetAngleVectors(angles, fwd, NULL_VECTOR, NULL_VECTOR);
	velocity[0] = fwd[0] * 600.0;
	velocity[1] = fwd[1] * 600.0;
	velocity[2] = 750.0;
	TeleportEntity(client, NULL_VECTOR, NULL_VECTOR, velocity);
	s_fJumpedAt = GetGameTime();
	CreateTimer(0.1, Timer_JumpLanding, g_iBossUserId, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_JumpLanding(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	float airborne = GetGameTime() - s_fJumpedAt;
	if (client == 0 || client != g_iBoss || !IsPlayerAlive(client) || airborne > 5.0)
	{
		return Plugin_Stop;
	}
	if (airborne < 0.3 || !(GetEntityFlags(client) & FL_ONGROUND))
	{
		return Plugin_Continue;
	}
	float pos[3], target[3];
	GetClientAbsOrigin(client, pos);
	Titan_CreateParticleAt("ExplosionCore_MidAir", pos, 2.0);
	EmitAmbientSound(POWERS_BLAST_SOUND, pos);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (!Legends_IsFoe(client, victim))
		{
			continue;
		}
		GetClientAbsOrigin(victim, target);
		float distance = GetVectorDistance(pos, target);
		if (distance <= POWERS_BLAST_RADIUS)
		{
			float damage = POWERS_BLAST_DAMAGE * (1.0 - 0.5 * distance / POWERS_BLAST_RADIUS);
			SDKHooks_TakeDamage(victim, client, client, damage, DMG_BLAST);
		}
	}
	return Plugin_Stop;
}

/* --------------------------------- cloak ---------------------------------- */

/** A spy legend walks off disguised as its victim. */
public void Powers_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = g_iBoss;
	if (client == 0 || s_iPower != LegendPower_Cloak || event.GetInt("attacker") != g_iBossUserId
		|| TF2_GetPlayerClass(client) != TFClass_Spy || !IsPlayerAlive(client))
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim == 0 || victim == client || (event.GetInt("death_flags") & 32))
	{
		return;
	}
	TF2_DisguisePlayer(client, view_as<TFTeam>(GetClientTeam(victim)), TF2_GetPlayerClass(victim), victim);
}
