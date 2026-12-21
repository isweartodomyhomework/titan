// titan-mvm: where the fort of the Defend the Fort run (#1142, run-fort.sp) stands. A VScript
// search of TF2's own nav mesh around the bomb hatch (func_capturezone): nav areas past the hatch's
// edge (Run_FortNear), at most RUN_FORT_RING farther and RUN_FORT_RISE up or down, never in a spawn
// room, big enough for it; of those the one nearest the robots' spawn (the side they come from).
// The script answers through its own targetname ("tf;x y z", or "tf" for none).

static const char g_sFortScript[] =
	"function TitanFort_Spot(hx, hy, hz, near, far, rise, rx, ry, rz) {\n"
... "	local h = Vector(hx, hy, hz), r = Vector(rx, ry, rz), t = {}, best = null, score = 0\n"
... "	NavMesh.GetNavAreasInRadius(h, far, t)\n"
... "	foreach (k, area in t) {\n"
... "		if (area.HasAttributeTF(6) || area.GetSizeX() < 48 || area.GetSizeY() < 48)\n"
... "			continue\n"
... "		local p = area.GetCenter(), d = p - h\n"
... "		if (d.Length2D() < near || d.Length2D() > far || d.z > rise || d.z < -rise)\n"
... "			continue\n"
... "		local s = (p - r).Length()\n"
... "		if (best == null || s < score) {\n"
... "			best = p\n"
... "			score = s\n"
... "		}\n"
... "	}\n"
... "	self.KeyValueFromString(\"targetname\", best == null ? \"tf\" : format(\"tf;%.0f %.0f %.0f\", best.x, best.y, best.z))\n"
... "}\n";

float g_fFortSpot[3];
float g_fFortHatch[3];
float g_fFortYaw;
int g_iFortScript = INVALID_ENT_REFERENCE;

/** The bomb hatch: the middle of its floor and its half size; false when the map has none. */
static bool Fort_Hatch(float centre[3], float &half)
{
	int zone = -1, found = -1;
	while ((zone = FindEntityByClassname(zone, "func_capturezone")) != -1)
	{
		if (found == -1 || GetEntProp(zone, Prop_Send, "m_iTeamNum") == view_as<int>(TFTeam_Blue))
		{
			found = zone;
		}
	}
	if (found == -1)
	{
		return false;
	}
	float origin[3], mins[3], maxs[3];
	GetEntPropVector(found, Prop_Send, "m_vecOrigin", origin);
	GetEntPropVector(found, Prop_Send, "m_vecMins", mins);
	GetEntPropVector(found, Prop_Send, "m_vecMaxs", maxs);
	centre[0] = origin[0] + (mins[0] + maxs[0]) * 0.5;
	centre[1] = origin[1] + (mins[1] + maxs[1]) * 0.5;
	centre[2] = origin[2] + mins[2] + 16.0;
	float x = (maxs[0] - mins[0]) * 0.5, y = (maxs[1] - mins[1]) * 0.5;
	half = x > y ? x : y;
	return true;
}

static int Fort_Script()
{
	int ent = EntRefToEntIndex(g_iFortScript);
	if (ent > 0)
	{
		return ent;
	}
	ent = CreateEntityByName("logic_script");
	if (ent == -1)
	{
		return -1;
	}
	DispatchKeyValue(ent, "targetname", "titan_mvm_fort_script");
	DispatchSpawn(ent);
	SetVariantString(g_sFortScript);
	AcceptEntityInput(ent, "RunScriptCode");
	g_iFortScript = EntIndexToEntRef(ent);
	return ent;
}

/** The nav area by the hatch nearest the robots' spawn (the side they come from). */
bool Fort_Find()
{
	float half;
	if (!Fort_Hatch(g_fFortHatch, half))
	{
		return false;
	}
	float red[3], robots[3];
	if (!Route_SpawnCentre(view_as<int>(TFTeam_Red), red) || !Route_RobotSpawn(red, robots))
	{
		robots = g_fFortHatch;
	}
	int ent = Fort_Script();
	if (ent == -1)
	{
		return false;
	}
	float near = Run_FortNear(half);
	char cmd[256], reply[64], xyz[3][12];
	FormatEx(cmd, sizeof(cmd), "TitanFort_Spot(%.1f, %.1f, %.1f, %.1f, %.1f, %.1f, %.1f, %.1f, %.1f)", g_fFortHatch[0], g_fFortHatch[1], g_fFortHatch[2], near, near + RUN_FORT_RING, RUN_FORT_RISE, robots[0], robots[1], robots[2]);
	DispatchKeyValue(ent, "targetname", "");
	SetVariantString(cmd);
	AcceptEntityInput(ent, "RunScriptCode"); // runs now, in this frame
	GetEntPropString(ent, Prop_Data, "m_iName", reply, sizeof(reply));
	if (strncmp(reply, "tf;", 3) != 0 || ExplodeString(reply[3], " ", xyz, sizeof(xyz), sizeof(xyz[])) != 3)
	{
		return false;
	}
	for (int k = 0; k < 3; k++)
	{
		g_fFortSpot[k] = StringToFloat(xyz[k]);
	}
	// It faces the hatch, so its front is what the defenders see.
	g_fFortYaw = RadToDeg(ArcTangent2(g_fFortHatch[1] - g_fFortSpot[1], g_fFortHatch[0] - g_fFortSpot[0]));
	return true;
}

/** Map change or plugin end: the script entity goes. */
void Fort_SpotCleanup()
{
	int ent = EntRefToEntIndex(g_iFortScript);
	if (ent > 0)
	{
		RemoveEntity(ent);
	}
	g_iFortScript = INVALID_ENT_REFERENCE;
}
