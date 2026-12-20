// titan-legends: the fight. Every hit on the legend robot is capped at 150 and
// scored on `legend:<id>` for a human attacker (law `boss_damage` like
// titan-seasonal/boss.sp); damage no player dealt (falls, map hazards) is
// blocked unless it kills, so the pool loses exactly the robot health: the
// scored hits plus `remaining` of `legend.killed`. A lost wave with the
// legend alive is `legend.wave.lost` (once per wave). Everything else a
// player does (a Titan Law code of the damage table, on any server) is
// `legend:do:<code>`: it hits the legend at the front (Fight_OnLaw). The HUD
// shows the legend's phase and each player's own damage on this robot.
// On a normal server the legend is neutral (#862, neutral.sp): a hit from
// either team scores the same way, and a fatal hit from its own side of the
// moment moves it across first so TF2 credits a normal kill and assists.
// A legend that is not the pool's (an admin's test, a Legend Egg, #1075;
// admin.sp Legends_ReportsPool) reports no counters, kill or wave lost, and
// the Law codes of hitting or killing it do not hit the front legend.

/** Userid of the last legend robot killed that was not the pool's, and when (its kill's Law code comes after). */
static int s_iUnreportedVictim;
static float s_fUnreportedAt;

/** The scored damage of `client` on the robot now on this server. */
static void Fight_AddYours(int client, int credited)
{
	if (g_iBossDamageOf != g_iBossUserId)
	{
		for (int i = 0; i <= MaxClients; i++)
		{
			g_iBossDamage[i] = 0;
		}
		g_iBossDamageOf = g_iBossUserId;
	}
	if (client > 0 && client <= MaxClients)
	{
		g_iBossDamage[client] += credited;
	}
}

/** A player who left takes their count with them (the slot is reused). */
void Fight_ClearYours(int client)
{
	if (client > 0 && client <= MaxClients)
	{
		g_iBossDamage[client] = 0;
	}
}

public Action Fight_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype,
	int &weapon, float damageForce[3], float damagePosition[3], int damagecustom)
{
	if (victim != g_iBoss || damage <= 0.0)
	{
		return Plugin_Continue;
	}
	int health = GetClientHealth(victim);
	if (attacker == victim)
	{
		damage = 0.0;
		return Plugin_Changed;
	}
	if (attacker < 1 || attacker > MaxClients || !IsClientInGame(attacker))
	{
		// A kill trigger (pit, trigger_hurt) still kills: its health is `remaining`.
		if (damage >= float(health))
		{
			g_iBossFatalRemaining = health;
			return Plugin_Continue;
		}
		damage = 0.0;
		return Plugin_Changed;
	}
	// Robot servers: the legend's own robots do not score. A neutral legend scores from both teams.
	if (!Neutral_IsActive() && GetClientTeam(attacker) == GetClientTeam(victim))
	{
		return Plugin_Continue;
	}
	float capped = Legends_CapHit(damage);
	int credited = Legends_Credit(capped, health);
	if (credited > 0 && g_bApi && !IsFakeClient(attacker) && Legends_ReportsPool())
	{
		char key[48];
		Format(key, sizeof(key), "%s:%s", TITAN_COUNTER_LEGEND, g_Boss.id);
		TitanAPI_AddCounter(attacker, key, SpawnOpts_PoolCredit(victim, health, credited)); // in configured units (#1081)
	}
	if (credited > 0 && !IsFakeClient(attacker))
	{
		Fight_AddYours(attacker, credited);
	}
	Legends_Law(attacker, LAW_BOSS_DAMAGE, credited);
	if (inflictor != attacker)
	{
		Legends_Law(inflictor, LAW_BOSS_DAMAGE, credited);
	}
	if (credited >= health)
	{
		// A neutral legend does not cross sides here (#1079): friendly fire is on,
		// so a kill from its own side of the moment is credited as any other.
		g_iBossFatalRemaining = health - credited;
	}
	if (capped != damage)
	{
		damage = capped;
		return Plugin_Changed;
	}
	return Plugin_Continue;
}

public void Fight_OnTakeDamagePost(int victim, int attacker, int inflictor, float damage, int damagetype,
	int weapon, const float damageForce[3], const float damagePosition[3], int damagecustom)
{
	// Runs before TF2 kills the player: health <= 0 here means this hit kills.
	int health = victim == g_iBoss ? GetClientHealth(victim) : 0;
	if (health <= 0)
	{
		return;
	}
	// Still standing: a "fatal" hit that was not (rounding, healing) does not count.
	g_iBossLastHealth = health;
	g_iBossFatalRemaining = -1;
	BossBar_Update(victim); // the boss health bar drains (#1082)
}

public void Fight_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iBoss == 0 || event.GetInt("userid") != g_iBossUserId)
	{
		return;
	}
	if (event.GetInt("death_flags") & 32)
	{
		return; // feign death
	}
	Fight_Killed(GetClientOfUserId(event.GetInt("attacker")));
}

static void Fight_Killed(int attacker)
{
	int victim = g_iBoss;
	bool report = Legends_ReportsPool();
	if (!report)
	{
		s_iUnreportedVictim = g_iBossUserId;
		s_fUnreportedAt = GetGameTime();
	}
	int remaining = SpawnOpts_Remaining(victim, Legends_Remaining(g_iBossFatalRemaining, g_iBossLastHealth, g_iBossRobotHealth));
	char legendId[32], title[128], color[8];
	strcopy(legendId, sizeof(legendId), g_Boss.id);
	Legends_Title(g_Boss, title, sizeof(title));
	Legends_TeamColor(g_Boss, color, sizeof(color));
	Spawn_Clear();
	bool byPlayer = attacker != victim && Legends_IsHuman(attacker);
	if (g_bApi && report)
	{
		TitanAPI_FlushCounters(0, true);
		JSONObject payload = new JSONObject();
		char steamId[32];
		if (byPlayer && TitanAPI_GetSteamId64(attacker, steamId, sizeof(steamId)))
		{
			payload.SetString("killer", steamId);
		}
		else
		{
			payload.SetNull("killer");
		}
		payload.SetString("legendId", legendId);
		payload.SetInt("remaining", remaining);
		TitanAPI_Emit(0, TITAN_EV_LEGEND_KILLED, payload, TITAN_EV_LEGEND_KILLED_FLAGS);
		delete payload;
	}
	if (byPlayer)
	{
		char attackerName[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(attacker, attackerName, sizeof(attackerName), "\x05");
		Titan_PrintNamed(0, "\x07%s%s\x01 was destroyed by %s!", color, title, attackerName);
	}
	else
	{
		PrintToChatAll("\x07%s%s\x01 was destroyed!", color, title);
	}
	EmitSoundToAll(LEGENDS_KILL_SOUND);
}

/** The legend left the fight (beaten elsewhere, asleep): no kill is reported. */
void Fight_Despawn(const char[] reason)
{
	if (g_iBoss == 0)
	{
		return;
	}
	int client = g_iBoss;
	char title[128], color[8];
	Legends_Title(g_Boss, title, sizeof(title));
	Legends_TeamColor(g_Boss, color, sizeof(color));
	Spawn_Clear();
	if (IsClientInGame(client) && IsPlayerAlive(client))
	{
		ForcePlayerSuicide(client);
	}
	PrintToChatAll("\x07%s%s\x01 %s.", color, title, reason);
}

void Fight_OnDisconnect(int client)
{
	Fight_ClearYours(client);
	if (client == g_iBoss)
	{
		Spawn_Clear(true); // no rename while it leaves (#998)
	}
}

/* --------------------------------- waves ---------------------------------- */

static void Fight_OpenWindow()
{
	if (!g_bRobotServer)
	{
		return;
	}
	if (g_iBoss != 0)
	{
		Spawn_Clear();
	}
	g_bWindowOpen = true;
	g_fWindowOpenedAt = GetEngineTime();
	g_bSpawnedThisWindow = false;
	g_bWaveLostSent = false;
}

static void Fight_CloseWindow()
{
	g_bWindowOpen = false;
	if (g_iBoss != 0)
	{
		Spawn_Clear();
	}
}

/** The robots won with the legend alive: it heals 2% of its pool, 4% in its last stand (server side). */
static void Fight_WaveLost()
{
	if (g_bWaveLostSent || g_iBoss == 0 || !IsPlayerAlive(g_iBoss) || Legends_CountHumans() == 0)
	{
		return;
	}
	g_bWaveLostSent = true;
	if (g_bApi && Legends_ReportsPool())
	{
		JSONObject payload = new JSONObject();
		payload.SetString("legendId", g_Boss.id);
		TitanAPI_Emit(0, TITAN_EV_LEGEND_WAVE_LOST, payload, TITAN_EV_LEGEND_WAVE_LOST_FLAGS);
		delete payload;
	}
	char title[128], color[8];
	Legends_Title(g_Boss, title, sizeof(title));
	Legends_TeamColor(g_Boss, color, sizeof(color));
	bool lastStand = StrEqual(g_Boss.phase, "lastStand");
	PrintToChatAll("\x07%s%s\x01 won the wave and heals %d%% of its health.", color, title, lastStand ? 4 : 2);
}

public void Fight_OnWaveBegin(Event event, const char[] name, bool dontBroadcast)
{
	Fight_OpenWindow();
}

public void Fight_OnRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	// Machine Attacks opens on mvm_begin_wave; Attack on Teufort on each round.
	if (!Legends_IsMvM())
	{
		Fight_OpenWindow();
	}
}

public void Fight_OnWaveComplete(Event event, const char[] name, bool dontBroadcast)
{
	Fight_CloseWindow();
}

public void Fight_OnWaveFailed(Event event, const char[] name, bool dontBroadcast)
{
	Fight_WaveLost();
	Fight_CloseWindow();
}

public void Fight_OnRoundWin(Event event, const char[] name, bool dontBroadcast)
{
	// The legend's side won (BLU, or RED while the humans play BLU on Attack on Teufort).
	if (g_bRobotServer && event.GetInt("team") == g_iRobotTeam)
	{
		Fight_WaveLost();
	}
	// A neutral legend (#862) leaves at the round end; it never counts toward a win.
	if (!g_bRobotServer && g_iBoss != 0)
	{
		Fight_Despawn("left at the round end");
	}
	Fight_CloseWindow();
}

/** The legend's robot and pool on every human's HUD (each power tick). */
void Fight_ShowHud()
{
	if (g_iBoss == 0 || !IsPlayerAlive(g_iBoss))
	{
		return;
	}
	char title[128], robot[16], robotMax[16], pool[16], phase[40], yours[16];
	Legends_Title(g_Boss, title, sizeof(title));
	Titan_FormatNumber(GetClientHealth(g_iBoss), robot, sizeof(robot));
	Titan_FormatNumber(g_iBossRobotHealth, robotMax, sizeof(robotMax));
	Titan_FormatNumber(g_Boss.health, pool, sizeof(pool));
	phase[0] = '\0';
	if (g_Boss.phaseLabel[0] != '\0')
	{
		FormatEx(phase, sizeof(phase), " · %s", g_Boss.phaseLabel);
	}
	bool fresh = g_iBossDamageOf == g_iBossUserId;
	if (g_Boss.blu)
	{
		SetHudTextParams(-1.0, 0.12, 1.1, 153, 204, 255, 255, 0, 0.0, 0.0, 0.0);
	}
	else
	{
		SetHudTextParams(-1.0, 0.12, 1.1, 255, 64, 64, 255, 0, 0.0, 0.0, 0.0);
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Legends_IsHuman(client))
		{
			Titan_FormatNumber(fresh ? g_iBossDamage[client] : 0, yours, sizeof(yours));
			ShowSyncHudText(client, g_hHud, "%s%s\nRobot %s / %s HP · Legend %s HP left\nYour damage: %s", title, phase, robot, robotMax, pool, yours);
		}
	}
}

/**
 * Titan_OnLaw: while a legend is awake, a human's Law code of the damage table
 * becomes counter `legend:do:<code>` (the count, or the amount for heal and
 * headshot damage); the API turns it into damage on the front legend. Not
 * when `victim` is a legend robot that is not the pool's (test, egg).
 */
void Fight_OnLaw(int client, const char[] code, int amount, int victim)
{
	if (!g_bApi || amount <= 0 || !Legends_IsHuman(client) || !Poll_IsLive() || !Legends_IsPlayCode(code))
	{
		return;
	}
	if (victim > 0 && victim <= MaxClients && IsClientInGame(victim)
		&& ((victim == g_iBoss && !Legends_ReportsPool())
			|| (GetClientUserId(victim) == s_iUnreportedVictim && GetGameTime() - s_fUnreportedAt < 2.0)))
	{
		return;
	}
	char key[64];
	FormatEx(key, sizeof(key), "legend:do:%s", code);
	TitanAPI_AddCounter(client, key, amount);
}
