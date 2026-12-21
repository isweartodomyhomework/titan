// titan-mvm: the fort's health on TF2's own boss bar for every player (#1142), copied from the side
// quest boss bar (titan-missions/sidequest-bossbar.sp, #1092) so Defend the Fort works while side
// quests stay off. Server side only: the map's monster_resource (m_iBossHealthPercentageByte
// 0..255, 0 hides it), or one made when the map has none. TF2 has one bar: while a Tank, MONOCULUS,
// Horsemann or Merasmus is alive, or something else (a side quest, a titan legend) shows a value,
// the run leaves it alone and keeps the HUD line and the marker. The bar goes to 0 when the run
// ends (won, lost, map change).

static int s_iFortBarResource = INVALID_ENT_REFERENCE;
static int s_iFortBarWritten;      // the byte the run wrote last, 0 = none
static const char s_sFortValveBosses[][] = { "tank_boss", "eyeball_boss", "headless_hatman", "merasmus" };

void FortBar_OnMapStart()
{
	s_iFortBarResource = INVALID_ENT_REFERENCE;
	s_iFortBarWritten = 0;
}

/** A boss of TF2's own is alive: it drives the bar itself. */
static bool FortBar_ValveBoss()
{
	for (int i = 0; i < sizeof(s_sFortValveBosses); i++)
	{
		if (FindEntityByClassname(-1, s_sFortValveBosses[i]) != -1)
		{
			return true;
		}
	}
	return false;
}

/** The monster_resource entity, made when the map has none and `create`; -1 when none. */
static int FortBar_Resource(bool create)
{
	int entity = EntRefToEntIndex(s_iFortBarResource);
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
		s_iFortBarResource = INVALID_ENT_REFERENCE;
		return -1;
	}
	s_iFortBarResource = EntIndexToEntRef(entity);
	return entity;
}

static void FortBar_Write(int resource, int value)
{
	SetEntProp(resource, Prop_Send, "m_iBossHealthPercentageByte", value);
	if (HasEntProp(resource, Prop_Send, "m_iBossState"))
	{
		SetEntProp(resource, Prop_Send, "m_iBossState", 0);
	}
	s_iFortBarWritten = value;
}

/** Every run tick: the bar follows the fort's health while the run may drive it. */
void FortBar_Tick(int health, int most)
{
	bool valveBoss = FortBar_ValveBoss();
	int resource = FortBar_Resource(!valveBoss);
	if (resource == -1)
	{
		return;
	}
	int current = GetEntProp(resource, Prop_Send, "m_iBossHealthPercentageByte");
	if (!Run_BarFree(current, s_iFortBarWritten, valveBoss))
	{
		s_iFortBarWritten = 0; // someone else's bar now: never clear it
		return;
	}
	FortBar_Write(resource, Run_BarByte(health, most));
}

/** The run ended: the bar goes to 0 unless someone else drives it now. */
void FortBar_Clear()
{
	if (s_iFortBarWritten == 0)
	{
		return;
	}
	int resource = FortBar_Resource(false);
	if (resource != -1 && GetEntProp(resource, Prop_Send, "m_iBossHealthPercentageByte") == s_iFortBarWritten)
	{
		FortBar_Write(resource, 0);
	}
	s_iFortBarWritten = 0;
}
