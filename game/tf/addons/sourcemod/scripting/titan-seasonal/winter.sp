// titan-seasonal: winter snow and fog (legacy titan/event/winter/snow/* and
// the snow visibility check of titan/event.sp OnPlayerRunCmd). `!snow`
// (and aliases) toggles the `snow` game setting and creates / removes the
// snow attached to the player: snowflakes in Christmas phase 2 and snow dust
// for all of Christmas. The flakes only render when the sky is above the
// player (checked every 0.25 s instead of every tick).
//
// Players with `snow` on get their snow on every spawn while there is any
// (Christmas or a Weather Machine), and the setting works from `!snow`, the
// settings menu and the website alike (titantf/titan#558). The fog is a
// controller of our own: the map's fog is never changed, so players with
// `snow` off keep the map's look, and turning it off puts that look back.
//
// Weather Machine (titan-consumables, titantf/titan#1064): the native
// TitanSeasonal_StartSnow makes the flakes fall for every player who keeps
// `snow` on until the map ends, any time of year (outside Christmas: flakes
// only, no snow dust or fog).
//
// Each player's flakes and snow dust are sent only to that player
// (titantf/titan#1145): before, every client also drew the snow of every
// player near it, one full set per player in view.

#define SNOW_MODEL "particle/snow.vmt"
#define SNOW_FOG_NAME "titan_snow_fog"
#define MAP_FOG_NAME  "titan_map_fog"

int g_iSnowFlake[MAXPLAYERS + 1][3];
int g_iSnowDust[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };
bool g_bWeatherSnow; // a Weather Machine made it snow on this map
static int g_iSnowOwner[TITAN_ENTITY_SLOTS]; // snow entity -> the player it belongs to

static const float g_flFlakeHeight[3] = { 20.0, 85.0, 160.0 };
static const char g_sFlakeSpread[3][] = { "100", "300", "200" };
static const char g_sFlakeSpreadSpeed[3][] = { "100", "200", "300" };
static const char g_sFlakeSpeed[3][] = { "25", "50", "75" };
static const char g_sFlakeStart[3][] = { "1", "2", "1" };
static const char g_sFlakeRate[3][] = { "125", "200", "250" };

void Winter_Init()
{
	for (int client = 0; client <= MaxClients; client++)
	{
		for (int i = 0; i < 3; i++)
		{
			g_iSnowFlake[client][i] = INVALID_ENT_REFERENCE;
		}
	}
	static const char aliases[][] = { "sm_snow", "sm_hidesnow", "sm_togglesnow", "sm_fog", "sm_hidefog", "sm_togglefog" };
	for (int i = 0; i < sizeof(aliases); i++)
	{
		RegConsoleCmd(aliases[i], Command_SnowFog, "Toggle snow and fog");
	}
	CreateTimer(0.25, Timer_SnowVisibility, _, TIMER_REPEAT);
	HookEvent("player_spawn", Event_WinterSpawn);
}

void Winter_OnMapStart()
{
	g_bWeatherSnow = false; // a Weather Machine lasts until the map ends
}

/** The flakes fall on this map: Christmas phase 2 or a Weather Machine. */
bool Winter_Snowing()
{
	return g_bWeatherSnow || Holiday_Active(Holiday_ChristmasPhase2);
}

/** There is snow or fog to show on this map: Christmas or a Weather Machine. */
static bool Winter_Visible()
{
	return Winter_Snowing() || Holiday_Active(Holiday_Christmas);
}

/** The player's `snow` setting changed (command, settings menu or website): show or hide it now. */
void Winter_ApplySetting(int client)
{
	if (!g_bSnowSetting[client])
	{
		Winter_HideSnow(client);
	}
	else if (Winter_Visible() && Seasonal_IsHuman(client) && IsPlayerAlive(client))
	{
		Winter_CreateSnow(client);
	}
}

/**
 * Native TitanSeasonal_StartSnow(): a Weather Machine. False when it already
 * snows here or there is no room for entities (the item is refunded).
 */
public any Native_StartSnow(Handle plugin, int numParams)
{
	if (Winter_Snowing() || !Titan_CanSpawnEntity())
	{
		return false;
	}
	g_bWeatherSnow = true;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Seasonal_IsHuman(client) && g_bSnowSetting[client] && IsPlayerAlive(client))
		{
			Winter_CreateSnow(client);
		}
	}
	return true;
}

/** Native TitanSeasonal_IsSnowing(). */
public any Native_IsSnowing(Handle plugin, int numParams)
{
	return Winter_Snowing();
}

/**
 * player_spawn: players with `snow` on get their snow back on every spawn while
 * there is any (a respawn also resets the player's fog to the map's).
 */
public void Event_WinterSpawn(Event event, const char[] name, bool dontBroadcast)
{
	if (Winter_Visible())
	{
		RequestFrame(Frame_WinterSpawn, event.GetInt("userid"));
	}
}

public void Frame_WinterSpawn(any userid)
{
	int client = GetClientOfUserId(userid);
	if (Winter_Visible() && Seasonal_IsHuman(client) && g_bSnowSetting[client] && IsPlayerAlive(client))
	{
		Winter_CreateSnow(client);
	}
}

public Action Command_SnowFog(int client, int args)
{
	if (client == 0)
	{
		Seasonal_Reply(client, "This command can only be run by players.");
		return Plugin_Handled;
	}
	g_bSnowSetting[client] = !g_bSnowSetting[client];
	if (g_bApi)
	{
		TitanAPI_SetSetting(client, "snow", g_bSnowSetting[client] ? 1 : 0);
	}
	if (!g_bSnowSetting[client])
	{
		Seasonal_Reply(client, "Snow and fog are now hidden. Type !snow to show them again.");
	}
	else if (Winter_Visible())
	{
		Seasonal_Reply(client, "Snow and fog are now visible.");
	}
	else
	{
		Seasonal_Reply(client, "Snow and fog are on. It is not snowing on this map right now.");
	}
	Winter_ApplySetting(client);
	return Plugin_Handled;
}

int Winter_Smokestack(const char[] spread, const char[] spreadSpeed, const char[] speed, const char[] startSize,
	const char[] endSize, const char[] rate, const char[] material, const char[] amount)
{
	int entity = CreateEntityByName("env_smokestack");
	if (entity <= MaxClients)
	{
		return -1;
	}
	DispatchKeyValue(entity, "BaseSpread", spread);
	DispatchKeyValue(entity, "SpreadSpeed", spreadSpeed);
	DispatchKeyValue(entity, "Speed", speed);
	DispatchKeyValue(entity, "StartSize", startSize);
	DispatchKeyValue(entity, "EndSize", endSize);
	DispatchKeyValue(entity, "Rate", rate);
	DispatchKeyValue(entity, "RenderColor", "255 255 255");
	DispatchKeyValue(entity, "RenderAmt", amount);
	DispatchKeyValue(entity, "SmokeMaterial", material);
	return entity;
}

/** Snow entity `entity` is sent to `client` only (the player it falls around). */
static void Winter_OwnSnow(int entity, int client)
{
	if (!Titan_EntSlot(entity))
	{
		return;
	}
	g_iSnowOwner[entity] = client;
	Winter_NotAlways(entity);
	SDKHook(entity, SDKHook_SetTransmit, Hook_SnowTransmit);
}

/** Parented entities can be flagged always-sent, which skips the transmit hook. */
static void Winter_NotAlways(int entity)
{
	int flags = GetEdictFlags(entity);
	if (flags & FL_EDICT_ALWAYS)
	{
		SetEdictFlags(entity, flags ^ FL_EDICT_ALWAYS);
	}
}

public Action Hook_SnowTransmit(int entity, int viewer)
{
	Winter_NotAlways(entity);
	return viewer == g_iSnowOwner[entity] ? Plugin_Continue : Plugin_Handled;
}

/** The snow of `client`: flakes while it snows, snow dust and fog for all of Christmas. */
void Winter_CreateSnow(int client)
{
	if (!Seasonal_IsHuman(client) || !IsPlayerAlive(client))
	{
		return;
	}
	Winter_KillSnow(client);
	float origin[3];
	GetEntPropVector(client, Prop_Send, "m_vecOrigin", origin);
	if (Winter_Snowing())
	{
		for (int i = 0; i < 3; i++)
		{
			if (!Titan_CanSpawnEntity())
			{
				break;
			}
			int flake = Winter_Smokestack(g_sFlakeSpread[i], g_sFlakeSpreadSpeed[i], g_sFlakeSpeed[i], g_sFlakeStart[i], "1",
				g_sFlakeRate[i], SNOW_MODEL, "200");
			if (flake == -1)
			{
				continue;
			}
			DispatchKeyValue(flake, "JetLength", "200");
			DispatchKeyValue(flake, "Twist", "1");
			DispatchKeyValue(flake, "RenderMode", "18");
			DispatchKeyValue(flake, "Angles", "180 0 0");
			DispatchSpawn(flake);
			ActivateEntity(flake);
			float pos[3];
			pos = origin;
			pos[2] += g_flFlakeHeight[i];
			TeleportEntity(flake, pos, NULL_VECTOR, NULL_VECTOR);
			SetVariantString("!activator");
			AcceptEntityInput(flake, "SetParent", client);
			Winter_OwnSnow(flake, client);
			AcceptEntityInput(flake, "TurnOn");
			g_iSnowFlake[client][i] = EntIndexToEntRef(flake);
		}
	}
	if (Holiday_Active(Holiday_Christmas) && Titan_CanSpawnEntity())
	{
		int dust = Winter_Smokestack("100", "70", "7", "200", "2", "1", "particle/particle_smokegrenade1.vmt", "135");
		if (dust != -1)
		{
			DispatchKeyValue(dust, "WindAngle", "-90 180 -90");
			DispatchKeyValue(dust, "WindSpeed", "15");
			DispatchKeyValue(dust, "JetLength", "300");
			DispatchKeyValue(dust, "Twist", "20");
			DispatchSpawn(dust);
			TeleportEntity(dust, origin, NULL_VECTOR, NULL_VECTOR);
			SetVariantString("!activator");
			AcceptEntityInput(dust, "SetParent", client);
			Winter_OwnSnow(dust, client);
			AcceptEntityInput(dust, "TurnOn");
			g_iSnowDust[client] = EntIndexToEntRef(dust);
		}
		Winter_CreateFog(client);
	}
}

/** The env_fog_controller named `name`, or -1. */
static int Winter_FindFog(const char[] name)
{
	char target[64];
	int fog = -1;
	while ((fog = FindEntityByClassname(fog, "env_fog_controller")) != -1)
	{
		GetEntPropString(fog, Prop_Data, "m_iName", target, sizeof(target));
		if (StrEqual(target, name))
		{
			return fog;
		}
	}
	return -1;
}

/** A fog controller of our own (the map's is never changed); fogEnable false = no fog. */
static int Winter_OwnFog(const char[] name, bool fogEnable)
{
	int fog = Winter_FindFog(name);
	if (fog != -1 || !Titan_CanSpawnEntity())
	{
		return fog;
	}
	fog = CreateEntityByName("env_fog_controller");
	if (fog <= MaxClients)
	{
		return -1;
	}
	DispatchKeyValue(fog, "targetname", name);
	DispatchKeyValue(fog, "fogenable", fogEnable ? "1" : "0");
	DispatchKeyValue(fog, "fogblend", "0");
	DispatchKeyValue(fog, "fogcolor", "221 249 241");
	DispatchKeyValue(fog, "fogcolor2", "221 249 241");
	DispatchKeyValueFloat(fog, "fogstart", -100.0);
	DispatchKeyValueFloat(fog, "fogend", 500.0);
	DispatchKeyValueFloat(fog, "fogmaxdensity", 0.10);
	DispatchSpawn(fog);
	if (fogEnable)
	{
		AcceptEntityInput(fog, "TurnOn");
	}
	return fog;
}

/** Legacy CreateFog + SetFogController: the player sees the snow fog. */
void Winter_CreateFog(int client)
{
	if (Winter_OwnFog(SNOW_FOG_NAME, true) != -1)
	{
		SetVariantString(SNOW_FOG_NAME);
		AcceptEntityInput(client, "SetFogController");
	}
}

/**
 * Puts the map's own fog back on the player: the map's master controller (the
 * one players start with), named for the input when it has no name, or a
 * controller without fog when the map has none.
 */
static void Winter_RestoreFog(int client)
{
	if (Winter_FindFog(SNOW_FOG_NAME) == -1)
	{
		return; // nobody got the snow fog on this map
	}
	char target[64];
	int named = Winter_FindFog(MAP_FOG_NAME);
	int mapFog = named;
	bool master = false;
	int fog = -1;
	while (named == -1 && (fog = FindEntityByClassname(fog, "env_fog_controller")) != -1)
	{
		GetEntPropString(fog, Prop_Data, "m_iName", target, sizeof(target));
		if (StrEqual(target, SNOW_FOG_NAME))
		{
			continue;
		}
		// The game's pick: the first with the Master flag, else the first one.
		bool isMaster = (GetEntProp(fog, Prop_Data, "m_spawnflags") & 1) != 0;
		if (mapFog == -1 || (isMaster && !master))
		{
			mapFog = fog;
			master = isMaster;
		}
	}
	if (mapFog == -1)
	{
		mapFog = Winter_OwnFog(MAP_FOG_NAME, false);
		if (mapFog == -1)
		{
			return;
		}
	}
	GetEntPropString(mapFog, Prop_Data, "m_iName", target, sizeof(target));
	if (target[0] == '\0')
	{
		// Unnamed, so no map logic can target it: a name is safe to add.
		DispatchKeyValue(mapFog, "targetname", MAP_FOG_NAME);
		strcopy(target, sizeof(target), MAP_FOG_NAME);
	}
	SetVariantString(target);
	AcceptEntityInput(client, "SetFogController");
}

/** `snow` turned off: the player's snow goes and the map's fog comes back. */
void Winter_HideSnow(int client)
{
	Winter_KillSnow(client);
	if (Seasonal_IsHuman(client))
	{
		Winter_RestoreFog(client);
	}
}

void Winter_KillSnow(int client)
{
	if (client <= 0 || client > MaxClients)
	{
		return;
	}
	int dust = EntRefToEntIndex(g_iSnowDust[client]);
	if (dust > MaxClients && IsValidEntity(dust))
	{
		RemoveEntity(dust);
	}
	g_iSnowDust[client] = INVALID_ENT_REFERENCE;
	for (int i = 0; i < 3; i++)
	{
		int flake = EntRefToEntIndex(g_iSnowFlake[client][i]);
		if (flake > MaxClients && IsValidEntity(flake))
		{
			RemoveEntity(flake);
		}
		g_iSnowFlake[client][i] = INVALID_ENT_REFERENCE;
	}
}

public bool Trace_DontHitSelf(int entity, int mask, any data)
{
	return entity != data;
}

/** Flakes are visible only under the sky (legacy OnPlayerRunCmd trace straight up). */
public Action Timer_SnowVisibility(Handle timer)
{
	if (!Winter_Snowing())
	{
		return Plugin_Continue;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Seasonal_IsHuman(client) || !IsPlayerAlive(client) || EntRefToEntIndex(g_iSnowFlake[client][0]) <= MaxClients)
		{
			continue;
		}
		float eyes[3], up[3];
		GetClientEyePosition(client, eyes);
		up[0] = -90.0;
		TR_TraceRayFilter(eyes, up, MASK_SOLID, RayType_Infinite, Trace_DontHitSelf, client);
		if (!TR_DidHit())
		{
			continue;
		}
		char surface[64];
		TR_GetSurfaceName(null, surface, sizeof(surface));
		bool sky = StrEqual(surface, "TOOLS/TOOLSSKYBOX") || StrEqual(surface, "TOOLS/TOOLSSKYBOX2D");
		for (int i = 0; i < 3; i++)
		{
			int flake = EntRefToEntIndex(g_iSnowFlake[client][i]);
			if (flake > MaxClients && IsValidEntity(flake))
			{
				DispatchKeyValue(flake, "RenderColor", sky ? "255 255 255" : "0 0 0");
				DispatchKeyValue(flake, "RenderAmt", sky ? "135" : "0");
			}
		}
	}
	return Plugin_Continue;
}
