// Where players can really walk, for include/titan/spots.inc (titantf/titan#1309).
//
// A nav mesh alone is not enough: nav_generate does not see player clips, so
// many maps have nav areas behind fences, on skybox ledges and outside the
// play space, linked to the real map through the clip walls. Once per map this
// walks the nav graph out from the team spawns (spawn room areas and
// info_player_teamspawn; in MvM only RED's), and crosses each link only when a
// hull trace from where it entered the area to the next area is clear of the
// world, player clips and grates (entities such as doors, gates, spawn
// visualizers, buildings and props do not count: they open, break or only
// stop the robots, so setup gates do not cut the map in two). A
// link that only a jump clears passes too. The areas it reaches are the
// playable set; the picker and the point check use nothing else.
//
// The walk is shared by every plugin on the server (one table in the VScript
// root, keyed by map) and runs in small steps from a timer, so it never
// stalls a frame. Until it is done the picker falls back to the nav's own
// team reachability. The plugin whose step finishes it logs one line: areas,
// reached, seeds, links the walls turned down and why (world, start = the
// hull began in a wall, pass:<class> = entities it went through).
#if defined _titan_spots_reach_included
 #endinput
#endif
#define _titan_spots_reach_included

#define TITAN_SPOTS_REACH_BUDGET 40  // links traced per step and plugin
#define TITAN_SPOTS_REACH_WAIT 30    // 0.1 s ticks after map start before the first step

stock int g_iTitanSpotsReachTicks;

// MASK: SOLID 1 | WINDOW 2 | GRATE 8 | MOVEABLE 0x4000 | PLAYERCLIP 0x10000 = 81931.
// Directions: 0 north (-y), 1 east (+x), 2 south (+y), 3 west (-x).
stock const char TITAN_SPOTS_REACH_SCRIPT[] =
	"function TitanSpots_ReachWhy(f, k) {\n"
... "	f.why[k] <- (k in f.why ? f.why[k] : 0) + 1\n"
... "}\n"
... "function TitanSpots_ReachClear(f, s, e) {\n"
... "	local from = s, ign = null\n"
... "	for (local i = 0; i < 4; i++) {\n"
... "		local t = { start = from, end = e, hullmin = Vector(-12, -12, 0), hullmax = Vector(12, 12, 40), mask = 81931 }\n"
... "		if (ign != null) t.ignore <- ign\n"
... "		TraceHull(t)\n"
... "		if (!(\"hit\" in t) || !t.hit) return null\n"
... "		local h = \"enthit\" in t ? t.enthit : null, solid = (\"startsolid\" in t) && t.startsolid\n"
... "		if (h == null || h.entindex() == 0) return solid ? \"start\" : \"world\"\n"
... "		TitanSpots_ReachWhy(f, \"pass:\" + h.GetClassname())\n"
... "		ign = h\n"
... "		if (!solid && (\"endpos\" in t)) from = t.endpos\n"
... "	}\n"
... "	return \"deep\"\n"
... "}\n"
... "function TitanSpots_ReachCross(f, a, b, d, from) {\n"
... "	local p = a.ComputeClosestPointInPortal(b, d, from)\n"
... "	local q = Vector(p.x + (d == 1 ? 20 : (d == 3 ? -20 : 0)), p.y + (d == 2 ? 20 : (d == 0 ? -20 : 0)), 0)\n"
... "	local lo = b.GetCorner(0), hi = b.GetCorner(2)\n"
... "	q.x = q.x < lo.x ? lo.x : (q.x > hi.x ? hi.x : q.x)\n"
... "	q.y = q.y < lo.y ? lo.y : (q.y > hi.y ? hi.y : q.y)\n"
... "	q.z = b.GetZ(q)\n"
... "	local top = from.z > q.z ? from.z : q.z\n"
... "	local w = TitanSpots_ReachClear(f, Vector(from.x, from.y, from.z + 20), Vector(q.x, q.y, top + 20))\n"
... "	if (w == null || TitanSpots_ReachClear(f, Vector(from.x, from.y, top + 56), Vector(q.x, q.y, top + 56)) == null)\n"
... "		return q\n"
... "	TitanSpots_ReachWhy(f, w)\n"
... "	return null\n"
... "}\n"
... "function TitanSpots_ReachSeed(f, a, p) {\n"
... "	local id = a.GetID()\n"
... "	if (id in f.seen) return\n"
... "	f.seen[id] <- true\n"
... "	f.entry[id] <- Vector(p.x, p.y, a.GetZ(p))\n"
... "	f.queue.append(a)\n"
... "	f.seeds += 1\n"
... "}\n"
... "function TitanSpots_ReachInit() {\n"
... "	local all = {}\n"
... "	NavMesh.GetAllAreas(all)\n"
... "	local f = { map = GetMapName(), areas = all.len(), done = false, ok = false, trusted = null, seen = {}, entry = {}, queue = [], qi = 0, seeds = 0, blocked = 0, why = {} }\n"
... "	local mvm = IsMannVsMachineMode()\n"
... "	foreach (k, a in all)\n"
... "		if (a.HasAttributeTF(mvm ? 2 : 6)) TitanSpots_ReachSeed(f, a, a.GetCenter())\n"
... "	for (local e = Entities.FindByClassname(null, \"info_player_teamspawn\"); e != null; e = Entities.FindByClassname(e, \"info_player_teamspawn\")) {\n"
... "		local t = e.GetTeam(), p = e.GetOrigin()\n"
... "		if (t != 2 && (t != 3 || mvm)) continue\n"
... "		local a = NavMesh.GetNavArea(p + Vector(0, 0, 16), 128.0)\n"
... "		if (a == null) a = NavMesh.GetNearestNavArea(p, 256.0, false, true)\n"
... "		if (a != null) TitanSpots_ReachSeed(f, a, p)\n"
... "	}\n"
... "	if (f.areas > 0) ::tsReach <- f\n"
... "	return f\n"
... "}\n"
... "function TitanSpots_ReachState() {\n"
... "	return (\"tsReach\" in getroottable()) && ::tsReach.map == GetMapName() ? ::tsReach : null\n"
... "}\n"
... "function TitanSpots_ReachRun(budget) {\n"
... "	local f = TitanSpots_ReachState()\n"
... "	if (f == null) f = TitanSpots_ReachInit()\n"
... "	if (f.done || f.areas == 0) return false\n"
... "	while (budget > 0 && f.qi < f.queue.len()) {\n"
... "		local a = f.queue[f.qi]\n"
... "		f.qi += 1\n"
... "		local from = f.entry[a.GetID()]\n"
... "		for (local d = 0; d < 4; d++) {\n"
... "			local adj = {}\n"
... "			a.GetAdjacentAreas(d, adj)\n"
... "			foreach (k, b in adj) {\n"
... "				local id = b.GetID()\n"
... "				if (id in f.seen) continue\n"
... "				budget--\n"
... "				local q = TitanSpots_ReachCross(f, a, b, d, from)\n"
... "				if (q == null) {\n"
... "					f.blocked += 1\n"
... "					continue\n"
... "				}\n"
... "				f.seen[id] <- true\n"
... "				f.entry[id] <- q\n"
... "				f.queue.append(b)\n"
... "			}\n"
... "		}\n"
... "	}\n"
... "	if (f.qi < f.queue.len()) return false\n"
... "	f.done = true\n"
... "	f.ok = f.seeds > 0\n"
... "	f.entry = {}\n"
... "	return true\n"
... "}\n"
... "function TitanSpots_ReachStep(budget) {\n"
... "	local fin = TitanSpots_ReachRun(budget), f = TitanSpots_ReachState(), w = \"-\"\n"
... "	if (f == null) {\n"
... "		self.KeyValueFromString(\"targetname\", \"tsr 1 0 0 0 0 0 0 -\")\n"
... "		return\n"
... "	}\n"
... "	if (fin) {\n"
... "		w = \"\"\n"
... "		foreach (k, n in f.why)\n"
... "			if (w.len() < 150) w += (w == \"\" ? \"\" : \",\") + k + \"=\" + n\n"
... "		if (w == \"\") w = \"-\"\n"
... "	}\n"
... "	self.KeyValueFromString(\"targetname\", format(\"tsr %d %d %d %d %d %d %d %s\", f.done ? 1 : 0, f.ok ? 1 : 0, f.areas, f.queue.len(), f.seeds, f.blocked, fin ? 1 : 0, w))\n"
... "}\n";

/** Map start: walk the nav from the spawns in small steps (shared by every plugin), after the map has settled. */
stock void TitanSpots_ReachOnMapStart()
{
	g_iTitanSpotsReachTicks = 0;
	CreateTimer(0.1, TitanSpots_ReachTimer, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

public Action TitanSpots_ReachTimer(Handle timer)
{
	if (++g_iTitanSpotsReachTicks < TITAN_SPOTS_REACH_WAIT)
	{
		return Plugin_Continue;
	}
	int ent = TitanSpots_Script();
	if (ent == -1)
	{
		// No room for the script entity yet; try again, but not forever.
		return g_iTitanSpotsReachTicks < 600 ? Plugin_Continue : Plugin_Stop;
	}
	char cmd[40], reply[256];
	DispatchKeyValue(ent, "targetname", "");
	FormatEx(cmd, sizeof(cmd), "TitanSpots_ReachStep(%d)", TITAN_SPOTS_REACH_BUDGET);
	SetVariantString(cmd);
	AcceptEntityInput(ent, "RunScriptCode"); // runs now, in this frame
	GetEntPropString(ent, Prop_Data, "m_iName", reply, sizeof(reply));
	char part[9][192];
	if (ExplodeString(reply, " ", part, sizeof(part), sizeof(part[])) != 9 || !StrEqual(part[0], "tsr"))
	{
		return Plugin_Stop; // VScript is off: the picker keeps the nav's own reachability
	}
	if (StringToInt(part[1]) == 0)
	{
		return Plugin_Continue;
	}
	if (StringToInt(part[7]) == 1)
	{
		char map[64];
		GetCurrentMap(map, sizeof(map));
		LogMessage("spots reach map=%s navAreas=%s reached=%s seeds=%s blockedLinks=%s ok=%s why=%s (#1309)",
			map, part[3], part[4], part[5], part[6], part[2], part[8]);
	}
	return Plugin_Stop;
}

// Point checks for one spot: spawn rooms, hurt triggers and the walk (#1265, #1309).

/** A fallback spot (near a player or an item) must also be one players can walk to from a spawn (#1309). */
stock bool TitanSpots_Reachable(const float pos[3])
{
	char reason[48];
	if (TitanSpots_NavOk(pos, reason, sizeof(reason)))
	{
		return true;
	}
	g_iTitanSpotsRejects[TitanSpotReject_Unreachable]++;
	return false;
}

/**
 * The nav area at `pos` (titantf/titan#1265): not a spawn room, and a team can
 * walk to it from its spawn. True when the map has no nav mesh or VScript is
 * off; else false with the reason for the player.
 */
stock bool TitanSpots_NavOk(const float pos[3], char[] reason, int maxlen)
{
	int ent = TitanSpots_Script();
	if (ent == -1)
	{
		return true;
	}
	char cmd[96], reply[32];
	DispatchKeyValue(ent, "targetname", "");
	FormatEx(cmd, sizeof(cmd), "TitanSpots_At(%.0f, %.0f, %.0f)", pos[0], pos[1], pos[2]);
	SetVariantString(cmd);
	AcceptEntityInput(ent, "RunScriptCode"); // runs now, in this frame
	GetEntPropString(ent, Prop_Data, "m_iName", reply, sizeof(reply));
	if (StrEqual(reply, "tsa room"))
	{
		strcopy(reason, maxlen, "that is inside a spawn room");
		return false;
	}
	if (StrEqual(reply, "tsa unreachable") || StrEqual(reply, "tsa off") || StrEqual(reply, "tsa fenced"))
	{
		strcopy(reason, maxlen, "players cannot walk to that place");
		return false;
	}
	return true;
}

/**
 * One point the finder did not pick itself (an egg's or an admin's aim point,
 * a legend's teleport target) gets the finder's place checks (#1265): out of
 * every spawn room (func_respawnroom) and damaging trigger_hurt, and on a map
 * with a nav mesh on a nav area that is no spawn room and that a team can walk
 * to. False with the reason for the player; with `log` each refusal is logged
 * with `who` (a search that tries many points logs its summary instead).
 */
stock bool TitanSpots_PointOk(const float pos[3], const char[] who, char[] reason, int maxlen, bool log = true)
{
	TitanSpots_ReadMap();
	bool ok = true;
	if (TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 32.0))
	{
		strcopy(reason, maxlen, "that is inside a spawn room");
		g_iTitanSpotsRejects[TitanSpotReject_SpawnRoom]++;
		ok = false;
	}
	else if (TitanSpots_InTrigger(pos, TITAN_SPOTS_HURTS, 0.0))
	{
		strcopy(reason, maxlen, "that place hurts players");
		g_iTitanSpotsRejects[TitanSpotReject_Hurt]++;
		ok = false;
	}
	else if (!TitanSpots_NavOk(pos, reason, maxlen))
	{
		g_iTitanSpotsRejects[StrContains(reason, "walk") != -1 ? TitanSpotReject_Unreachable : TitanSpotReject_SpawnRoom]++;
		ok = false;
	}
	if (!ok && log)
	{
		char map[64];
		GetCurrentMap(map, sizeof(map));
		LogMessage("spots %s map=%s refused %.0f %.0f %.0f: %s (#1265)", who, map, pos[0], pos[1], pos[2], reason);
	}
	return ok;
}
