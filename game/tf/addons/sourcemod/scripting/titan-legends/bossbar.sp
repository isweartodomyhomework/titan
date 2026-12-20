// titan-legends: the boss health bar at the top of the screen (#1082), TF2's
// own bar of MONOCULUS and the Horsemann (monster_resource,
// m_iBossHealthPercentageByte 0..255; 0 hides it). Server side only: the
// map's monster_resource, or one created when the map has none. The bar shows
// the legend's health over its robot health (BossBar_MaxHealth) on its spawn,
// on every hit (Fight_OnTakeDamagePost) and every LEGENDS_BAR_TICK seconds
// (healing, a rescale), and goes to 0 when it leaves (Spawn_Clear: killed,
// removed, round or wave end, disconnect; the map change frees it). Valve's
// own bosses win: while a MONOCULUS, Horsemann, Merasmus or MvM tank is alive
// the bar is left to them. With several legends (#1080) the bar follows the
// one BossBar_Update was last called for, while it is a legend.

#define LEGENDS_BAR_TICK 0.5

static int s_iResource = INVALID_ENT_REFERENCE;
/** Userid of the legend the bar shows (the last BossBar_Update), 0 = none. */
static int s_iShownUserId;
static Handle s_hBarTimer;

/** The legend robot `client` is a legend now. */
static bool BossBar_IsLegend(int client)
{
	return client > 0 && client == g_iBoss;
}

/** Robot health (the bar's 100%) of the legend `client`. */
static int BossBar_MaxHealth(int client)
{
	return client == g_iBoss ? g_iBossRobotHealth : 0;
}

/** The bar's byte (0..255) for `health` of `maxHealth`: at least 1 while it stands, full when over its max. */
static int BossBar_Byte(int health, int maxHealth)
{
	if (health <= 0)
	{
		return 0;
	}
	if (maxHealth <= 0 || health >= maxHealth)
	{
		return 255;
	}
	int value = RoundToFloor(float(health) * 255.0 / float(maxHealth) + 0.5);
	return value < 1 ? 1 : value;
}

/** A boss of TF2's own is alive (it drives the bar itself); looked up at most every 0.25 s (hits come fast). */
static bool BossBar_ValveBossAlive()
{
	static const char classes[][] = { "tank_boss", "eyeball_boss", "headless_hatman", "merasmus" };
	static float checkedAt = -1.0;
	static bool alive = false;
	float now = GetGameTime();
	if (checkedAt >= 0.0 && now >= checkedAt && now - checkedAt < 0.25)
	{
		return alive;
	}
	checkedAt = now;
	alive = false;
	for (int i = 0; i < sizeof(classes) && !alive; i++)
	{
		alive = FindEntityByClassname(-1, classes[i]) != -1;
	}
	return alive;
}

/** The monster_resource entity, created when the map has none and `create`; -1 when none. */
static int BossBar_Resource(bool create)
{
	int entity = EntRefToEntIndex(s_iResource);
	if (entity > MaxClients && IsValidEntity(entity))
	{
		return entity;
	}
	entity = FindEntityByClassname(-1, "monster_resource");
	if (entity == -1 && create && Titan_CanSpawnEntity())
	{
		entity = CreateEntityByName("monster_resource");
		if (entity > MaxClients)
		{
			DispatchSpawn(entity);
		}
	}
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		s_iResource = INVALID_ENT_REFERENCE;
		return -1;
	}
	s_iResource = EntIndexToEntRef(entity);
	return entity;
}

static void BossBar_Write(int resource, int percent)
{
	SetEntProp(resource, Prop_Send, "m_iBossHealthPercentageByte", percent);
	if (HasEntProp(resource, Prop_Send, "m_iBossState"))
	{
		SetEntProp(resource, Prop_Send, "m_iBossState", 0);
	}
}

/** Show the bar for the legend `client` (and follow it from now on): its health now over its robot health. */
void BossBar_Update(int client)
{
	if (!BossBar_IsLegend(client) || !IsClientInGame(client) || !IsPlayerAlive(client))
	{
		return;
	}
	s_iShownUserId = GetClientUserId(client);
	if (s_hBarTimer == null)
	{
		s_hBarTimer = CreateTimer(LEGENDS_BAR_TICK, Timer_BossBar, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	if (BossBar_ValveBossAlive())
	{
		return;
	}
	int resource = BossBar_Resource(true);
	if (resource == -1)
	{
		return;
	}
	BossBar_Write(resource, BossBar_Byte(GetClientHealth(client), BossBar_MaxHealth(client)));
}

/** The legend `client` left: the bar goes to 0 (unless a boss of TF2's own has it). */
void BossBar_Hide(int client)
{
	if (client == 0 || client != GetClientOfUserId(s_iShownUserId))
	{
		return; // not shown, or another legend's bar (#1080)
	}
	s_iShownUserId = 0;
	if (BossBar_ValveBossAlive())
	{
		return;
	}
	int resource = BossBar_Resource(false);
	if (resource != -1)
	{
		BossBar_Write(resource, 0);
	}
}

/** Map end: the entity and the timer go with the map. */
void BossBar_Reset()
{
	s_iResource = INVALID_ENT_REFERENCE;
	s_iShownUserId = 0;
	s_hBarTimer = null;
}

public Action Timer_BossBar(Handle timer)
{
	int client = GetClientOfUserId(s_iShownUserId);
	if (!BossBar_IsLegend(client))
	{
		client = g_iBoss; // the one shown left: follow the legend still out
	}
	if (client == 0)
	{
		s_iShownUserId = 0;
		s_hBarTimer = null;
		return Plugin_Stop;
	}
	BossBar_Update(client);
	return Plugin_Continue;
}
