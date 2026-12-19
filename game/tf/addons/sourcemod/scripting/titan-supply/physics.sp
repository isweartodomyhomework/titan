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

#define SUPPLY_SOLID_BBOX 2         // SOLID_BBOX: a world-aligned box; swept player and bullet traces stop at it (SOLID_OBB_YAW lets player hulls through)
#define SUPPLY_COLLISION_DEBRIS 1   // COLLISION_GROUP_DEBRIS: collides with the world only
#define SUPPLY_COLLISION_SHOTS 0    // COLLISION_GROUP_NONE: the shot box meets players, bullets, melee, projectiles and blast lines alike
#define SUPPLY_SPAWN_HEIGHT 8.0     // a carrier starts this far above its spawn point
#define SUPPLY_LOOT_ABOVE 24.0      // landing loot starts this far above the top of the box (deeper than any gem box reaches below its origin)

/** The collision box of a supply row in world units: its bounds × its scale. */
void Supply_Box(const SupplyModel row, float mins[3], float maxs[3])
{
	float scale = StringToFloat(row.scale);
	for (int k = 0; k < 3; k++)
	{
		mins[k] = row.mins[k] * scale;
		maxs[k] = row.maxs[k] * scale;
	}
}

/** Height of a visible prop's origin above its carrier's origin, so both stand on the same floor. */
float Supply_Lift(const SupplyModel row)
{
	return SUPPLY_CARRIER_BOTTOM - row.mins[2] * StringToFloat(row.scale);
}

/**
 * The invisible physics carrier of a supply prop (#925): a native-size gift box
 * that falls, lands and is kept upright. Its hull lies inside every supply box,
 * so players and shots always meet the visible prop first, and it collides with
 * the world only. `name` receives its targetname (`prefix` + index).
 */
int Supply_CreateCarrier(const char[] classname, const char[] prefix, const float origin[3], const float ang[3], char[] name, int maxlen)
{
	int carrier = CreateEntityByName(classname);
	if (!Titan_IsValidEnt(carrier))
	{
		return -1;
	}
	float pos[3];
	pos = origin;
	pos[2] += SUPPLY_SPAWN_HEIGHT - SUPPLY_CARRIER_BOTTOM;
	Format(name, maxlen, "%s%d", prefix, carrier);
	DispatchKeyValue(carrier, "targetname", name);
	DispatchKeyValueVector(carrier, "origin", pos);
	DispatchKeyValueVector(carrier, "angles", ang);
	DispatchKeyValue(carrier, "model", MDL_SUPPLY_CARRIER);
	DispatchKeyValue(carrier, "massScale", "10000.0");
	DispatchKeyValue(carrier, "spawnflags", "4"); // SF_PHYSPROP_DEBRIS
	DispatchSpawn(carrier);
	SetEntityRenderMode(carrier, RENDER_TRANSCOLOR);
	SetEntityRenderColor(carrier, 0, 0, 0, 0);
	SetEntityCollisionGroup(carrier, SUPPLY_COLLISION_DEBRIS);
	return carrier;
}

/**
 * The visible model of a supply prop on `carrier`: a prop_dynamic_override whose
 * box is the row's box (bounds × scale, turned to its spawn yaw), never the
 * model's own unscaled hull. Its shot box carries that box for players and
 * shots; the model itself stays out of every trace (see Supply_CreateShotBox).
 * `model` is usually row.model (the Halloween chest also uses coffin_02 with
 * coffin_01's box). `pos` receives its origin.
 */
int Supply_CreateVisible(int carrier, const SupplyModel row, const char[] model, const char[] targetname, const float ang[3], float pos[3], int skin = -1)
{
	int visible = CreateEntityByName("prop_dynamic_override");
	if (!Titan_IsValidEnt(visible))
	{
		return -1;
	}
	GetEntPropVector(carrier, Prop_Data, "m_vecAbsOrigin", pos);
	pos[2] += Supply_Lift(row);
	DispatchKeyValue(visible, "targetname", targetname);
	DispatchKeyValueVector(visible, "origin", pos);
	DispatchKeyValueVector(visible, "angles", ang);
	DispatchKeyValue(visible, "solid", "2");
	DispatchKeyValue(visible, "model", model);
	DispatchKeyValue(visible, "modelscale", row.scale);
	if (skin >= 0)
	{
		SetEntProp(visible, Prop_Send, "m_nSkin", skin);
	}
	DispatchSpawn(visible);
	Supply_SetCollisionBox(visible, row, ang[1]);
	if (Supply_CreateShotBox(carrier, visible, row, ang[1], pos))
	{
		// The shot box stands in for the model: a solid scaled model would still
		// catch bullets on its own hitboxes, which modelscale throws off. The
		// engine's AddSolidFlags (FSOLID_NOT_SOLID) also takes it out of the
		// world's collision lists, which a bare m_usSolidFlags write does not.
		SetVariantString("self.AddSolidFlags(4)");
		AcceptEntityInput(visible, "RunScriptCode");
	}
	TeleportEntity(visible, pos, NULL_VECTOR, NULL_VECTOR); // moves the new box into the world's collision lists
	return visible;
}

/**
 * The shot box of a visible supply prop (#925): a hidden info_target with the
 * row's box, riding the same carrier, and the only solid part of the prop.
 * Bullet and melee traces test a studio model's hitboxes, not its box, and
 * modelscale throws those off: the Christmas tree (scale 0.5) took no bullet
 * at all, and props scaled up caught shots well outside the model. A
 * model-less entity is hit on its box, so players stop at it and every shot,
 * rocket and blast that reaches it passes its damage on to the visible prop,
 * which keeps its health and damage hooks. False when no box could be made.
 */
bool Supply_CreateShotBox(int carrier, int visible, const SupplyModel row, float yaw, const float pos[3])
{
	int box = CreateEntityByName("info_target");
	if (!Titan_IsValidEnt(box) || !Titan_EntSlot(box) || !Titan_EntSlot(visible))
	{
		if (Titan_IsValidServerEnt(box))
		{
			RemoveEntity(box);
		}
		return false;
	}
	DispatchKeyValueVector(box, "origin", pos);
	DispatchSpawn(box);
	if (!Supply_SizeShotBox(box, row, yaw))
	{
		RemoveEntity(box);
		return false;
	}
	SetEntityCollisionGroup(box, SUPPLY_COLLISION_SHOTS);
	SetEntProp(box, Prop_Data, "m_takedamage", 2);
	TeleportEntity(box, pos, NULL_VECTOR, NULL_VECTOR);
	Titan_SetParent(carrier, box);
	g_iShotBoxOwner[box] = EntIndexToEntRef(visible);
	g_iShotBox[visible] = EntIndexToEntRef(box);
	SDKHook(box, SDKHook_OnTakeDamage, Hook_ShotBoxDamage);
	return true;
}

/**
 * Make a new shot box solid with the row's box (bounds × scale, turned to
 * `yaw`) through the engine's own SetSolid and SetSize, which also file it in
 * the world's collision lists at that size. Writing m_vecMins/Maxs alone left
 * those lists with the empty box it spawned with: players walked into it and
 * most shots missed it. False when VScript did not run.
 */
bool Supply_SizeShotBox(int box, const SupplyModel row, float yaw)
{
	float mins[3], maxs[3], got[3];
	Supply_Box(row, mins, maxs);
	Supply_YawBox(mins, maxs, yaw);
	char code[256];
	FormatEx(code, sizeof(code), "self.SetSolid(%d);self.SetSize(Vector(%.3f,%.3f,%.3f),Vector(%.3f,%.3f,%.3f))",
		SUPPLY_SOLID_BBOX, mins[0], mins[1], mins[2], maxs[0], maxs[1], maxs[2]);
	SetVariantString(code);
	AcceptEntityInput(box, "RunScriptCode"); // runs now, in this frame
	GetEntPropVector(box, Prop_Send, "m_vecMaxs", got);
	return GetVectorDistance(got, maxs) < 0.01;
}

/** A shot on a shot box hurts its visible supply prop instead (only one that takes damage: drops and vaults). */
public Action Hook_ShotBoxDamage(int box, int &attacker, int &inflictor, float &damage, int &damagetype, int &weapon, float damageForce[3], float damagePosition[3])
{
	int visible = EntRefToEntIndex(g_iShotBoxOwner[box]);
	if (visible > 0 && GetEntProp(visible, Prop_Data, "m_takedamage") == 2)
	{
		SDKHooks_TakeDamage(visible, inflictor, attacker, damage, damagetype, weapon, damageForce, damagePosition, false);
	}
	return Plugin_Handled;
}

/** The visible supply prop of a shot box, else `entity` itself (aim traces meet the shot box first). */
int Supply_ShotTarget(int entity)
{
	if (Titan_EntSlot(entity))
	{
		int visible = EntRefToEntIndex(g_iShotBoxOwner[entity]);
		if (visible > 0)
		{
			return visible;
		}
	}
	return entity;
}

/** A visible supply prop or its shot box is gone: remove the other half's link (and the shot box). */
void Supply_ShotBoxDestroyed(int entity)
{
	int box = EntRefToEntIndex(g_iShotBox[entity]);
	g_iShotBox[entity] = INVALID_ENT_REFERENCE;
	g_iShotBoxOwner[entity] = INVALID_ENT_REFERENCE;
	if (box > 0)
	{
		g_iShotBoxOwner[box] = INVALID_ENT_REFERENCE;
		AcceptEntityInput(box, "Kill");
	}
}

/**
 * A random spawn yaw in 90 degree steps. The collision box is world-aligned, so
 * only at 0, 90, 180 or 270 degrees does it match the turned model exactly; at a
 * diagonal yaw it would stand out past the model and stop players short of it.
 */
float Supply_RandomYaw()
{
	return 90.0 * float(GetRandomInt(0, 3));
}

/**
 * The world-aligned box that holds a box turned by `yaw` degrees: the min and max
 * of its four turned corners. Height is unchanged.
 */
void Supply_YawBox(float mins[3], float maxs[3], float yaw)
{
	float c = Cosine(DegToRad(yaw)), s = Sine(DegToRad(yaw));
	float lo[2] = { 999999.0, 999999.0 }, hi[2] = { -999999.0, -999999.0 };
	for (int i = 0; i < 4; i++)
	{
		float x = (i & 1) ? maxs[0] : mins[0];
		float y = (i & 2) ? maxs[1] : mins[1];
		float wx = x * c - y * s, wy = x * s + y * c;
		lo[0] = wx < lo[0] ? wx : lo[0];
		lo[1] = wy < lo[1] ? wy : lo[1];
		hi[0] = wx > hi[0] ? wx : hi[0];
		hi[1] = wy > hi[1] ? wy : hi[1];
	}
	for (int k = 0; k < 2; k++)
	{
		mins[k] = lo[k];
		maxs[k] = hi[k];
	}
}

/**
 * Set the collision of a spawned supply prop to the row's box (bounds × scale)
 * turned to `yaw`, as a world-aligned SOLID_BBOX. Players walk into it and shots
 * hit it, also while it rides its carrier.
 */
void Supply_SetCollisionBox(int entity, const SupplyModel row, float yaw = 0.0)
{
	float mins[3], maxs[3];
	Supply_Box(row, mins, maxs);
	Supply_YawBox(mins, maxs, yaw);
	SetEntProp(entity, Prop_Send, "m_nSolidType", SUPPLY_SOLID_BBOX);
	SetEntProp(entity, Prop_Send, "m_usSolidFlags", GetEntProp(entity, Prop_Send, "m_usSolidFlags") & ~0x0004); // clear FSOLID_NOT_SOLID
	if (HasEntProp(entity, Prop_Send, "m_vecMinsPreScaled"))
	{
		float scale = StringToFloat(row.scale);
		float pre[3];
		for (int k = 0; k < 3; k++)
		{
			pre[k] = mins[k] / scale;
		}
		SetEntPropVector(entity, Prop_Send, "m_vecMinsPreScaled", pre);
		for (int k = 0; k < 3; k++)
		{
			pre[k] = maxs[k] / scale;
		}
		SetEntPropVector(entity, Prop_Send, "m_vecMaxsPreScaled", pre);
	}
	SetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
	SetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
}

/**
 * Grow a spawned pickup's touch box to cover the row's box (bounds × scale), so
 * a big holiday gem is picked up where it is seen. A row without bounds (the
 * plain gems) keeps the pickup's own box.
 */
void Supply_GrowBox(int entity, const SupplyModel row)
{
	float mins[3], maxs[3], own[3];
	Supply_Box(row, mins, maxs);
	GetEntPropVector(entity, Prop_Send, "m_vecMins", own);
	for (int k = 0; k < 3; k++)
	{
		mins[k] = own[k] < mins[k] ? own[k] : mins[k];
	}
	GetEntPropVector(entity, Prop_Send, "m_vecMaxs", own);
	for (int k = 0; k < 3; k++)
	{
		maxs[k] = own[k] > maxs[k] ? own[k] : maxs[k];
	}
	SetEntPropVector(entity, Prop_Send, "m_vecMins", mins);
	SetEntPropVector(entity, Prop_Send, "m_vecMaxs", maxs);
}

/** A point above the top of the visible prop on `carrier`: loot thrown on landing must not start inside its box. */
void Supply_LootPoint(int carrier, float pos[3])
{
	GetEntPropVector(carrier, Prop_Data, "m_vecAbsOrigin", pos);
	int visible = GetEntPropEnt(carrier, Prop_Send, "m_hEffectEntity");
	if (!Titan_IsValidEnt(visible))
	{
		pos[2] += SUPPLY_CARRIER_HEIGHT + SUPPLY_LOOT_ABOVE;
		return;
	}
	float maxs[3];
	GetEntPropVector(visible, Prop_Data, "m_vecAbsOrigin", pos);
	GetEntPropVector(visible, Prop_Send, "m_vecMaxs", maxs);
	pos[2] += maxs[2] + SUPPLY_LOOT_ABOVE;
}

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
