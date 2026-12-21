// titan-players: AFK handling (legacy titan/external/idle.sp). The idle system
// plugin (optional, include/idlesystem.inc) reports idle/return; we tag the
// name "AFK | name", make the player invulnerable while idle in a spawn room
// on normal game modes, and count `playtime:afk` seconds. `!afk` (#116) sets
// the same state by hand; moving, shooting or `!afk` again clears it.
// The AFK emote sprite of the legacy code belonged to the cosmetic effects
// (Store_CreateEmote, items domain) and is not drawn here. In arena modes an AFK
// player also sits out in spectator (arena_afk.sp, #1210).

#define AFK_PREFIX "AFK | "
/** Input ignored this long after `!afk` (keys still held while typing it). */
#define AFK_MANUAL_GRACE 2.0
#define AFK_MOVE_BUTTONS (IN_FORWARD | IN_BACK | IN_MOVELEFT | IN_MOVERIGHT | IN_JUMP | IN_DUCK | IN_ATTACK | IN_ATTACK2)

static bool g_bIdle[MAXPLAYERS + 1];
static bool g_bInSpawn[MAXPLAYERS + 1];
static bool g_bManualAfk[MAXPLAYERS + 1];
static float g_flManualAfkAt[MAXPLAYERS + 1];

void Idle_Init()
{
	RegConsoleCmd("sm_afk", Command_Afk, "Mark yourself AFK, or back again.");
	HookEvent("player_spawn", Event_IdleSpawn, EventHookMode_Post);
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "func_respawnroom")) != -1)
	{
		Idle_HookSpawnRoom(entity);
	}
}

void Idle_OnClientPutInServer(int client)
{
	g_bIdle[client] = false;
	g_bInSpawn[client] = false;
	g_bManualAfk[client] = false;
	ArenaAfk_OnClientReset(client);
}

void Idle_OnDisconnect(int client)
{
	g_bIdle[client] = false;
	g_bInSpawn[client] = false;
	g_bManualAfk[client] = false;
	ArenaAfk_OnClientReset(client);
}

/** Back from AFK by picking a team in an arena mode (arena_afk.sp). */
void Idle_Return(int client)
{
	if (g_bIdle[client])
	{
		Idle_SetBack(client);
		Titan_PrintToChat(client, "Welcome back! You are no longer AFK.");
	}
}

bool Idle_IsIdle(int client)
{
	if (g_bIdle[client])
	{
		return true;
	}
	return g_bIdleSystem && IdleSys_IsClientIdle(client);
}

public void OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "func_respawnroom"))
	{
		SDKHook(entity, SDKHook_SpawnPost, Hook_SpawnRoomSpawned);
	}
}

public void Hook_SpawnRoomSpawned(int entity)
{
	Idle_HookSpawnRoom(entity);
}

static void Idle_HookSpawnRoom(int entity)
{
	SDKHook(entity, SDKHook_StartTouchPost, Hook_SpawnRoomEnter);
	SDKHook(entity, SDKHook_EndTouchPost, Hook_SpawnRoomLeave);
}

public void Hook_SpawnRoomEnter(int entity, int other)
{
	if (other > 0 && other <= MaxClients)
	{
		g_bInSpawn[other] = true;
	}
}

public void Hook_SpawnRoomLeave(int entity, int other)
{
	if (other > 0 && other <= MaxClients)
	{
		g_bInSpawn[other] = false;
	}
}

public void Event_IdleSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client > 0 && g_bIdle[client] && g_bInSpawn[client] && Players_IsNormalMode())
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 0, 1);
	}
}

/** Idle system forward (public function; no include needed). */
public void IdleSys_OnClientIdle(int client)
{
	if (Players_IsHuman(client))
	{
		Idle_SetAway(client);
	}
}

public void IdleSys_OnClientReturn(int client, int time)
{
	if (Players_IsHuman(client))
	{
		Idle_SetBack(client);
	}
}

public Action Command_Afk(int client, int args)
{
	if (!Players_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (g_bIdle[client])
	{
		Idle_SetBack(client);
		Titan_PrintToChat(client, "Welcome back! You are no longer AFK.");
		return Plugin_Handled;
	}
	Idle_SetAway(client);
	g_bManualAfk[client] = true;
	g_flManualAfkAt[client] = GetEngineTime();
	Titan_PrintToChat(client, "You are now AFK. Move or type !afk again to come back.");
	return Plugin_Handled;
}

/** A player marked AFK by `!afk` comes back on the first movement or shot. */
public void OnPlayerRunCmdPost(int client, int buttons)
{
	if (g_bManualAfk[client] && (buttons & AFK_MOVE_BUTTONS) != 0
		&& GetEngineTime() - g_flManualAfkAt[client] > AFK_MANUAL_GRACE)
	{
		Idle_SetBack(client);
		Titan_PrintToChat(client, "Welcome back! You are no longer AFK.");
	}
}

/** AFK on: name tag, spawn-room protection on normal modes, `playtime:afk`. */
static void Idle_SetAway(int client)
{
	g_bIdle[client] = true;
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	if (StrContains(name, AFK_PREFIX) != 0)
	{
		Format(name, sizeof(name), "%s%s", AFK_PREFIX, name);
		SetClientName(client, name);
	}
	if (g_bInSpawn[client] && Players_IsNormalMode() && IsPlayerAlive(client))
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 0, 1);
	}
	ArenaAfk_OnAway(client); // arena modes: sit out in spectator (#1210)
}

static void Idle_SetBack(int client)
{
	g_bIdle[client] = false;
	g_bManualAfk[client] = false;
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	if (ReplaceString(name, sizeof(name), AFK_PREFIX, "") > 0)
	{
		SetClientName(client, name);
	}
	if (IsPlayerAlive(client))
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 2, 1);
	}
	ArenaAfk_OnBack(client);
}
