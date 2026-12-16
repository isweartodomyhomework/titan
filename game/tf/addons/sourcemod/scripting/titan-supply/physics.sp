// Physics props of titan-supply: crates stay upright, loot is thrown to open
// ground inside the map, and props that leave the map are removed.

#define SCATTER_TRIES 8
#define FALL_MARGIN 256.0   // units below the map before a prop counts as fallen out
#define OUT_SECONDS 2       // seconds outside the map before a prop is removed
#define TILT_LIMIT 30.0     // degrees a supply crate may lean
#define TILT_SECONDS 3      // seconds leaning before it is set upright
#define STAND_TRIES 3       // stand-ups per crate: one on a steep slope would hop for ever

// Fields of a g_hFalling entry.
enum
{
	WATCH_REF = 0,
	WATCH_UPRIGHT,
	WATCH_OUT,
	WATCH_TILT,
	WATCH_STANDS,
	WATCH_FIELDS
}

ArrayList g_hFalling;       // the physics props in the world, WATCH_* fields

/** Keep a supply prop (by targetname) upright while it falls. */
void Util_KeepUpright(int parent, const char[] name, const float pos[3], const float ang[3])
{
	int upright = CreateEntityByName("phys_keepupright");
	if (!Titan_IsValidServerEnt(upright))
	{
		return;
	}
	DispatchKeyValueVector(upright, "origin", pos);
	DispatchKeyValueVector(upright, "angles", ang);
	DispatchKeyValue(upright, "attach1", name);
	DispatchKeyValue(upright, "angularlimit", "45");
	DispatchSpawn(upright);
	Titan_SetParent(parent, upright);
	ActivateEntity(upright);
}

/** The map and its props, not players nor `data` and its children. */
public bool Trace_Ground(int entity, int mask, any data)
{
	return entity == 0 || (entity > MaxClients && entity != data && GetEntPropEnt(entity, Prop_Data, "m_pParent") != data);
}

/** A falling supply prop has ground right below it. */
bool Util_HasLanded(int parent)
{
	float mins[3], maxs[3], pos[3], end[3];
	GetEntPropVector(parent, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(parent, Prop_Send, "m_vecMaxs", maxs);
	GetEntPropVector(parent, Prop_Data, "m_vecAbsOrigin", pos);
	end = pos;
	end[2] += 16.0;
	if (TR_PointOutsideWorld(end))
	{
		return false; // in the void every trace hits: no loot there
	}
	end[2] = pos[2] - 8.0;
	TR_TraceHullFilter(pos, end, mins, maxs, MASK_SOLID, Trace_Ground, parent);
	return TR_DidHit();
}

/** A saved spawn point that is set (0 0 0 is not) and inside the map. */
bool Util_IsSpot(const float spot[3])
{
	static const float none[3] = { 0.0, 0.0, 0.0 };
	float pos[3];
	if (Titan_VectorsEqual(spot, none))
	{
		return false;
	}
	pos = spot;
	pos[2] += 16.0; // a point on the floor itself counts as outside
	return !TR_PointOutsideWorld(pos);
}

/** A random open point around `origin`, inside the map; right above it when no try fits. */
void Util_ScatterPoint(const float origin[3], float pos[3])
{
	static const float mins[3] = { -12.0, -12.0, -12.0 };
	static const float maxs[3] = { 12.0, 12.0, 12.0 };
	float start[3];
	start = origin;
	start[2] += 30.0;
	for (int i = 0; i < SCATTER_TRIES; i++)
	{
		pos[0] = start[0] + GetRandomFloat(-100.0, 100.0);
		pos[1] = start[1] + GetRandomFloat(-100.0, 100.0);
		pos[2] = start[2] + GetRandomFloat(10.0, 50.0);
		TR_TraceHullFilter(start, pos, mins, maxs, MASK_SOLID, Trace_WorldOnly);
		if (!TR_DidHit() && !TR_PointOutsideWorld(pos))
		{
			return;
		}
	}
	pos = start;
}

/** Map start: watch the physics props of this map. */
void Util_WatchFalls()
{
	delete g_hFalling;
	g_hFalling = new ArrayList(WATCH_FIELDS);
	CreateTimer(1.0, Timer_FellOut, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** Remove `entity` when it falls out of the map; `upright`: stand it up when it lies tipped over. */
void Util_WatchFall(int entity, bool upright = false)
{
	int i = g_hFalling.Push(EntIndexToEntRef(entity));
	g_hFalling.Set(i, upright, WATCH_UPRIGHT);
	g_hFalling.Set(i, 0, WATCH_OUT);
	g_hFalling.Set(i, 0, WATCH_TILT);
	g_hFalling.Set(i, 0, WATCH_STANDS);
}

/** Remove props that left the map (physics would move them for ever), stand up tipped crates. */
public Action Timer_FellOut(Handle timer)
{
	float mins[3], pos[3];
	GetEntPropVector(0, Prop_Send, "m_WorldMins", mins);
	for (int i = g_hFalling.Length - 1; i >= 0; i--)
	{
		int entity = EntRefToEntIndex(g_hFalling.Get(i, WATCH_REF));
		if (entity == INVALID_ENT_REFERENCE)
		{
			g_hFalling.Erase(i);
			continue;
		}
		GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", pos);
		pos[2] += 16.0;
		int out = TR_PointOutsideWorld(pos) ? g_hFalling.Get(i, WATCH_OUT) + 1 : 0;
		if (pos[2] < mins[2] - FALL_MARGIN || out >= OUT_SECONDS)
		{
			g_hFalling.Erase(i);
			Supply_Remove(entity);
			continue;
		}
		g_hFalling.Set(i, out, WATCH_OUT);
		if (g_hFalling.Get(i, WATCH_UPRIGHT) && g_hFalling.Get(i, WATCH_STANDS) < STAND_TRIES)
		{
			Util_StandUp(entity, i);
		}
	}
	return Plugin_Continue;
}

/** phys_keepupright cannot lift a heavy crate that lies on its side: set it upright again. */
static void Util_StandUp(int entity, int index)
{
	float ang[3], pos[3];
	GetEntPropVector(entity, Prop_Data, "m_angAbsRotation", ang);
	int tilted = FloatAbs(ang[0]) > TILT_LIMIT || FloatAbs(ang[2]) > TILT_LIMIT ? g_hFalling.Get(index, WATCH_TILT) + 1 : 0;
	if (tilted < TILT_SECONDS)
	{
		g_hFalling.Set(index, tilted, WATCH_TILT);
		return;
	}
	g_hFalling.Set(index, 0, WATCH_TILT);
	g_hFalling.Set(index, g_hFalling.Get(index, WATCH_STANDS) + 1, WATCH_STANDS);
	GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", pos);
	pos[2] += 24.0;
	ang[0] = 0.0;
	ang[2] = 0.0;
	TeleportEntity(entity, pos, ang, view_as<float>({ 0.0, 0.0, 0.0 }));
}
