// titan-legends: a robot of the wave becomes the legend. Once per wave window
// (LEGENDS_WAVE_DELAY after it opened), the next bot of the robots' side
// (Legends_RobotTeam: BLU, or RED while the humans play BLU on Attack on
// Teufort) that spawns is promoted; in a mission of one wave, again each time
// the last legend has been gone titan_legends_single_wave_interval seconds
// (#910, shorter with more humans: scale.sp), one at a time and never the same
// legend twice in a row (Legends_PickIndex). A legend is promoted with: the
// legend's class, its weapons and cosmetics by defindex (tf_econ_data names
// the entity; items without a defindex were skipped by the poll), the giant
// robot model at 1.9x (1.75x where that does not fit), the legend's robot
// health for the humans and the mode (scale.sp, #1052), its name in chat, over
// its head and on the scoreboard, and a tank-wave sound. On a normal server
// neutral.sp brings its own bot and calls Spawn_Promote (#862).

// tf_econ_data (vendored, enabled; no include in the repo): declared here,
// optional (AskPluginLoad2). Without it the legend keeps the bot's weapons.
native bool TF2Econ_GetItemClassName(int defindex, char[] buffer, int maxlen);
native int TF2Econ_GetItemLoadoutSlot(int defindex, TFClassType playerClass);
native bool TF2Econ_TranslateWeaponEntForClass(char[] buffer, int maxlen, TFClassType playerClass);

/** Where the legend stood and for how many power ticks (Spawn_SizeTick, #862). */
static float s_fLastPos[3];
static int s_iStillTicks;

void Spawn_MarkOptional()
{
	MarkNativeAsOptional("TF2Econ_GetItemClassName");
	MarkNativeAsOptional("TF2Econ_GetItemLoadoutSlot");
	MarkNativeAsOptional("TF2Econ_TranslateWeaponEntForClass");
}

/**
 * The window has room for a legend: none yet (LEGENDS_WAVE_DELAY after it
 * opened), or, in a one-wave mission, the last one left
 * titan_legends_single_wave_interval seconds ago (#910).
 */
static bool Spawn_WindowHasRoom()
{
	if (!g_bWindowOpen || g_iBoss != 0)
	{
		return false;
	}
	if (!g_bSpawnedThisWindow)
	{
		return GetEngineTime() - g_fWindowOpenedAt >= LEGENDS_WAVE_DELAY;
	}
	return Legends_RespawnDue(Legends_MaxWaves(), Scale_SingleWaveInterval(), GetEngineTime() - g_fBossGoneAt);
}

public void Spawn_OnPlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_bRobotServer || !Spawn_WindowHasRoom())
	{
		return;
	}
	int userid = event.GetInt("userid");
	int client = GetClientOfUserId(userid);
	if (client == 0 || !IsFakeClient(client) || GetClientTeam(client) != Legends_RobotTeam())
	{
		return;
	}
	// The MvM spawner sets the robot up right after the spawn: promote after it.
	CreateTimer(0.2, Timer_Promote, userid, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_Promote(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !Spawn_CanPromote(client))
	{
		return Plugin_Stop;
	}
	Legend legend;
	if (Poll_Pick(legend))
	{
		Spawn_Promote(client, legend);
		// A wave legend is a pool legend, even on a bot that was an egg or test legend before (#1075).
		Admin_MarkOrigin(GetClientUserId(client), LEGENDS_ORIGIN_POOL);
	}
	return Plugin_Stop;
}

static bool Spawn_CanPromote(int client)
{
	if (!g_bRobotServer || !g_bAttrib || !Spawn_WindowHasRoom() || Legends_CountHumans() == 0)
	{
		return false;
	}
	if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) != Legends_RobotTeam())
	{
		return false;
	}
	// Sentry busters keep their job.
	char text[PLATFORM_MAX_PATH];
	GetClientModel(client, text, sizeof(text));
	if (StrContains(text, "buster", false) != -1)
	{
		return false;
	}
	GetClientName(client, text, sizeof(text));
	return StrContains(text, "buster", false) == -1;
}

void Spawn_Promote(int client, const Legend legend)
{
	g_iBoss = client;
	g_iBossUserId = GetClientUserId(client);
	g_Boss = legend;
	g_iRobotTeam = GetClientTeam(client);
	// Tougher with every human in the fight and by mode (#862, #1052), still capped by the pool.
	g_iBossRobotHealth = SpawnOpts_Health(client, legend, Scale_SpawnHealth(legend)); // sm_spawnlegend health (#1081)
	g_iBossLastHealth = g_iBossRobotHealth;
	g_iBossFatalRemaining = -1;
	g_bSpawnedThisWindow = true;
	g_iLastSlot = legend.slot;

	TFClassType cls = view_as<TFClassType>(legend.classType);
	if (TF2_GetPlayerClass(client) != cls)
	{
		TF2_SetPlayerClass(client, cls, false, true);
		TF2_RegeneratePlayer(client);
	}

	// The spawner's attributes go; the legend is a slow, heavy giant with its robot health.
	TF2Attrib_RemoveAll(client);
	TF2Attrib_SetByDefIndex(client, 26, float(g_iBossRobotHealth - Legends_ClassBaseHealth(legend.classType)));
	TF2Attrib_SetByDefIndex(client, 107, 0.6);
	TF2Attrib_SetByDefIndex(client, 252, 0.4);
	TF2Attrib_SetByDefIndex(client, 329, 0.4);
	if (!g_bRobotServer)
	{
		// A neutral legend (#862): no medic, dispenser or health pack heals it, on either side.
		TF2Attrib_SetByDefIndex(client, 69, 0.0);
		TF2Attrib_SetByDefIndex(client, 109, 0.0);
	}

	Spawn_StripWearables(client);
	for (int i = 0; i < legend.weaponCount; i++)
	{
		Spawn_GiveWeapon(client, legend.classType, legend.weapons[i]);
	}
	for (int i = 0; i < legend.cosmeticCount; i++)
	{
		Spawn_GiveCosmetic(client, legend.classType, legend.cosmetics[i], legend.cosmeticPaint[i], legend.cosmeticStyle[i], legend.cosmeticUnusual[i]);
	}
	Spawn_RefillAmmo(client);
	Titan_SwitchToSlot(client, GetPlayerWeaponSlot(client, 0) != -1 ? 0 : 2);

	char model[PLATFORM_MAX_PATH];
	if (Legends_RobotModel(legend.classType, model, sizeof(model)))
	{
		SetVariantString(model);
		AcceptEntityInput(client, "SetCustomModel");
		SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
	}
	Spawn_SetScale(client, SpawnOpts_Scale(client, Spawn_HullHits(client, 0.0, LEGENDS_MODEL_SCALE) ? LEGENDS_GIANT_SCALE : LEGENDS_MODEL_SCALE));
	GetClientAbsOrigin(client, s_fLastPos);
	s_iStillTicks = 0;
	SetEntProp(client, Prop_Send, "m_bIsMiniBoss", 1);
	SetEntityHealth(client, g_iBossRobotHealth);
	Stats_Apply(client, legend); // giant robot strength (#1083)
	BossBar_Update(client); // the boss health bar (#1082)

	char title[128];
	Legends_Title(legend, title, sizeof(title));
	GetClientName(client, g_sBossOriginalName, sizeof(g_sBossOriginalName));
	SetClientName(client, title);
	Spawn_NameTag(client, title);

	SDKHook(client, SDKHook_OnTakeDamageAlive, Fight_OnTakeDamage);
	SDKHook(client, SDKHook_OnTakeDamageAlivePost, Fight_OnTakeDamagePost);

	char color[8], health[16];
	Legends_TeamColor(legend, color, sizeof(color));
	Titan_FormatNumber(g_iBossRobotHealth, health, sizeof(health));
	if (g_bRobotServer)
	{
		PrintToChatAll("\x07%s%s\x01 has joined the wave with \x07%s%s\x01 health!", color, title, color, health);
	}
	else
	{
		PrintToChatAll("\x07%s%s\x01 has joined the fight with \x07%s%s\x01 health: RED and BLU can both hurt it!", color, title, color, health);
	}
	EmitSoundToAll(LEGENDS_TANK_SOUND);
	Powers_Start(client);
	Neutral_OnPromoted(client);
	Scale_LogSpawn();
}

/* -------------------------------- size (#862) ------------------------------- */

/**
 * TF2's own SetModelScale input: the model, its hitboxes and the collision
 * bounds grow together (setting m_flModelScale alone leaves the bounds small).
 */
static void Spawn_SetScale(int client, float scale)
{
	char value[16];
	FormatEx(value, sizeof(value), "%.2f 0", scale);
	SetVariantString(value);
	AcceptEntityInput(client, "SetModelScale");
	SetEntPropFloat(client, Prop_Send, "m_flModelScale", scale);
}

public bool Spawn_TraceWorld(int entity, int contentsMask, any data)
{
	// The map only: players (the robots, the humans) move out of the way.
	return entity == 0 || entity > MaxClients;
}

/**
 * The player hull at `scale` hits the map from the legend's feet (a step up)
 * to `ahead` units in front of it: 0 tests where it stands.
 */
static bool Spawn_HullHits(int client, float ahead, float scale)
{
	float start[3], end[3], angles[3], dir[3];
	GetClientAbsOrigin(client, start);
	start[2] += 8.0;
	end = start;
	if (ahead > 0.0)
	{
		GetClientEyeAngles(client, angles);
		angles[0] = 0.0;
		GetAngleVectors(angles, dir, NULL_VECTOR, NULL_VECTOR);
		ScaleVector(dir, ahead);
		AddVectors(start, dir, end);
	}
	float mins[3], maxs[3];
	mins[0] = -24.0 * scale;
	mins[1] = -24.0 * scale;
	maxs[0] = 24.0 * scale;
	maxs[1] = 24.0 * scale;
	maxs[2] = 82.0 * scale;
	TR_TraceHullFilter(start, end, mins, maxs, MASK_PLAYERSOLID, Spawn_TraceWorld, client);
	return TR_DidHit();
}

/**
 * Each power tick: a legend above the giant size that has stood still for
 * LEGENDS_STUCK_SECONDS with the map in front of its hull (a door, a low
 * ceiling) where a giant would fit goes down to the giant size for good.
 */
void Spawn_SizeTick(int client)
{
	if (GetEntPropFloat(client, Prop_Send, "m_flModelScale") <= LEGENDS_GIANT_SCALE)
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	if (GetVectorDistance(pos, s_fLastPos) > LEGENDS_STUCK_UNITS)
	{
		s_fLastPos = pos;
		s_iStillTicks = 0;
		return;
	}
	if (++s_iStillTicks < LEGENDS_STUCK_SECONDS)
	{
		return;
	}
	s_iStillTicks = 0;
	if (Spawn_HullHits(client, 32.0, LEGENDS_MODEL_SCALE) && !Spawn_HullHits(client, 32.0, LEGENDS_GIANT_SCALE))
	{
		Spawn_SetScale(client, LEGENDS_GIANT_SCALE);
	}
}

/** Item entity setup (titan-seasonal Seasonal_CreateHat): defindex, unique quality, level 1. */
static void Spawn_InitItem(int item, int defindex)
{
	char netClass[64];
	GetEntityNetClass(item, netClass, sizeof(netClass));
	SetEntData(item, FindSendPropInfo(netClass, "m_iItemDefinitionIndex"), defindex);
	SetEntData(item, FindSendPropInfo(netClass, "m_bInitialized"), 1);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityLevel"), 1);
	SetEntData(item, FindSendPropInfo(netClass, "m_iEntityQuality"), 6);
	SetEntProp(item, Prop_Send, "m_bValidatedAttachedEntity", 1);
}

/** Replace the weapon of the item's slot with the item (a wearable weapon like a shield too; larper.sp too). */
void Spawn_GiveWeapon(int client, int classType, int defindex)
{
	char classname[64];
	if (!g_bEcon || !TF2Econ_GetItemClassName(defindex, classname, sizeof(classname)))
	{
		return;
	}
	TFClassType cls = view_as<TFClassType>(classType);
	int slot = Legends_WeaponSlot(classType, TF2Econ_GetItemLoadoutSlot(defindex, cls));
	if (slot == -1 || !TF2Econ_TranslateWeaponEntForClass(classname, sizeof(classname), cls))
	{
		return;
	}
	// Builders and sappers need object types set up: the stock one stays.
	if (StrEqual(classname, "tf_weapon_builder") || StrEqual(classname, "tf_weapon_sapper"))
	{
		return;
	}
	if (!Titan_CanSpawnEntity())
	{
		return;
	}
	bool wearable = StrContains(classname, "tf_wearable") == 0;
	if (wearable && g_hSDKEquipWearable == null)
	{
		return;
	}
	int item = CreateEntityByName(classname);
	if (item <= MaxClients || !IsValidEntity(item))
	{
		return;
	}
	Spawn_InitItem(item, defindex);
	DispatchSpawn(item);
	TF2_RemoveWeaponSlot(client, slot);
	if (wearable)
	{
		SDKCall(g_hSDKEquipWearable, client, item);
	}
	else
	{
		EquipPlayerWeapon(client, item);
	}
}

/** A cosmetic the legend's class can wear (head / misc slots), in the player's paint, style and unusual effect. */
static void Spawn_GiveCosmetic(int client, int classType, int defindex, int paint, int style, int unusual)
{
	if (g_hSDKEquipWearable == null || !Titan_CanSpawnEntity())
	{
		return;
	}
	if (g_bEcon)
	{
		int loadout = TF2Econ_GetItemLoadoutSlot(defindex, view_as<TFClassType>(classType));
		if (loadout != 7 && loadout != 8 && loadout != 10)
		{
			return;
		}
	}
	int hat = CreateEntityByName("tf_wearable");
	if (hat <= MaxClients || !IsValidEntity(hat))
	{
		return;
	}
	Spawn_InitItem(hat, defindex);
	if (unusual > 0)
	{
		SetEntData(hat, FindSendPropInfo("CTFWearable", "m_iEntityQuality"), 5);
	}
	DispatchSpawn(hat);
	if (g_bAttrib)
	{
		Spawn_LookAttributes(hat, paint, style, unusual);
	}
	SDKCall(g_hSDKEquipWearable, client, hat);
}

/** Paint (both teams), style and unusual effect as item attributes, like a backpack item (#860). */
static void Spawn_LookAttributes(int hat, int paint, int style, int unusual)
{
	if (paint >= 0)
	{
		// 142 set item tint RGB, 261 the same for BLU.
		TF2Attrib_SetByDefIndex(hat, 142, float(paint));
		TF2Attrib_SetByDefIndex(hat, 261, float(paint));
	}
	if (style >= 0)
	{
		// 542 item style override.
		TF2Attrib_SetByDefIndex(hat, 542, float(style));
	}
	if (unusual > 0)
	{
		// 134 attach particle effect.
		TF2Attrib_SetByDefIndex(hat, 134, float(unusual));
	}
}

/** The bot's own wearables (hats of the popfile, wearable weapons of its old class). */
static void Spawn_StripWearables(int client)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client)
		{
			RemoveEntity(entity);
		}
	}
}

/** Full reserve ammo for every weapon of the legend (also each power tick). */
void Spawn_RefillAmmo(int client)
{
	for (int slot = 0; slot < 3; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon <= MaxClients || !HasEntProp(weapon, Prop_Send, "m_iPrimaryAmmoType"))
		{
			continue;
		}
		int type = GetEntProp(weapon, Prop_Send, "m_iPrimaryAmmoType");
		if (type > 0)
		{
			GivePlayerAmmo(client, 200, type, true);
		}
	}
}

/** "Legend IV · Name" floating over the robot's head, in its team colour. */
static void Spawn_NameTag(int client, const char[] title)
{
	if (!Titan_CanSpawnEntity())
	{
		return;
	}
	int text = CreateEntityByName("point_worldtext");
	if (text <= MaxClients)
	{
		return;
	}
	DispatchKeyValue(text, "message", title);
	DispatchKeyValue(text, "textsize", "14");
	DispatchKeyValue(text, "orientation", "1");
	if (g_Boss.blu)
	{
		DispatchKeyValue(text, "color", "153 204 255 255");
	}
	else
	{
		DispatchKeyValue(text, "color", "255 64 64 255");
	}
	DispatchSpawn(text);
	float pos[3];
	GetClientAbsOrigin(client, pos);
	pos[2] += 175.0;
	TeleportEntity(text, pos, NULL_VECTOR, NULL_VECTOR);
	Titan_SetParent(client, text);
	g_iBossNameTag = EntIndexToEntRef(text);
}

/**
 * Undo the legend on its bot (the name, the tag, the attributes, the hooks)
 * and forget it. The bot itself stays to the game (dead, or killed by the caller).
 * leaving: the bot is disconnecting (also every client at a map change), so only
 * the state is forgotten; renaming it then crashes the server in SetName (#998).
 */
void Spawn_Clear(bool leaving = false)
{
	int client = g_iBoss;
	if (client != 0)
	{
		g_fBossGoneAt = GetEngineTime(); // a one-wave mission's next legend counts from here (#910)
	}
	Powers_Stop();
	Stats_Clear(client);
	BossBar_Hide(client); // the boss health bar goes (#1082)
	g_iBoss = 0;
	g_iBossUserId = 0;
	Admin_MarkOrigin(0, LEGENDS_ORIGIN_POOL); // the next legend on this bot is not an egg or test one (#1075)
	int tag = EntRefToEntIndex(g_iBossNameTag);
	if (tag > MaxClients)
	{
		RemoveEntity(tag);
	}
	g_iBossNameTag = INVALID_ENT_REFERENCE;
	// A neutral legend's bot leaves with it (#862): kicked, friendly fire back as it was.
	Neutral_OnCleared();
	if (client == 0 || leaving || !IsClientInGame(client))
	{
		g_sBossOriginalName[0] = '\0';
		return;
	}
	SDKUnhook(client, SDKHook_OnTakeDamageAlive, Fight_OnTakeDamage);
	SDKUnhook(client, SDKHook_OnTakeDamageAlivePost, Fight_OnTakeDamagePost);
	if (g_bAttrib)
	{
		TF2Attrib_RemoveAll(client);
	}
	SetEntProp(client, Prop_Send, "m_bIsMiniBoss", 0);
	Spawn_SetScale(client, 1.0);
	if (g_sBossOriginalName[0] != '\0')
	{
		SetClientName(client, g_sBossOriginalName);
	}
	g_sBossOriginalName[0] = '\0';
}
