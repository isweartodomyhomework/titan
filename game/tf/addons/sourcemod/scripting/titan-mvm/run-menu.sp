// titan-mvm: the Escort, Raid, Demolition, Civilian and Defend the Fort entries of !mission
// (#1095, #1096, #1142). A run is offered only where it can start: its convar is on, the map has a
// route to the robots' side and, for Escort, the server has the Civilian model (#865: never an
// Engineer stand-in). Otherwise the entry is not in the menu at all. Civilian needs no route but
// room for its 3 Engineers, Defend the Fort its model and a spot by the bomb hatch; a map without
// it shows the entry greyed out with the reason. While a run is set up or going on, the entries
// stay and say why they wait.

/** menu.sp: a run's menu id as a mission entry. False for a normal mission. */
bool Run_Entry(const char[] id, MissionEntry entry)
{
	int kind = Run_KindOf(id);
	if (kind == RUN_NONE)
	{
		return false;
	}
	strcopy(entry.name, sizeof(entry.name), g_sRunIds[kind]);
	FormatEx(entry.label, sizeof(entry.label), "the %s run", g_sRunNames[kind]);
	entry.tier = 0;
	entry.waves = 0;
	entry.kind = MISSION_WAVES;
	return true;
}

/** Whether `kind` can ever run on this map and server; `why` says why not. */
static bool Run_Offered(int kind, char[] why, int maxlen)
{
	if (g_cvRunOn[kind] == null || !g_cvRunOn[kind].BoolValue)
	{
		strcopy(why, maxlen, "off on this server");
		return false;
	}
	if (kind == RUN_ESCORT && !Civilian_HasModel())
	{
		strcopy(why, maxlen, "no Civilian model on this server");
		return false;
	}
	if (kind == RUN_CIVILIAN)
	{
		return Engineers_Room(why, maxlen);
	}
	if (kind == RUN_FORT)
	{
		return Fort_Room(why, maxlen);
	}
	if (Route_Plan() < RUN_ROUTE_MIN)
	{
		strcopy(why, maxlen, "no route to the robots' side on this map");
		return false;
	}
	return true;
}

/** Whether `kind` can be picked now; `why` says why not. */
bool Run_Available(int kind, char[] why, int maxlen)
{
	if (!Run_Offered(kind, why, maxlen))
	{
		return false;
	}
	if (g_RunPhase == RunPhase_Live || g_RunPhase == RunPhase_Over)
	{
		strcopy(why, maxlen, "a run is going on");
		return false;
	}
	if (g_RunPhase == RunPhase_Armed && g_iRunKind == kind)
	{
		strcopy(why, maxlen, "set up, ready up to start");
		return false;
	}
	return true;
}

/** menu.sp: the runs after the difficulty items; a run that cannot run here is left out (Civilian says why). */
void Run_MenuItems(Menu menu)
{
	char text[96], why[64];
	for (int kind = RUN_ESCORT; kind < RUN_KINDS; kind++)
	{
		if (!Run_Offered(kind, why, sizeof(why)))
		{
			Run_MenuWhyNot(menu, kind, why);
			continue;
		}
		bool ok = Run_Available(kind, why, sizeof(why));
		if (ok)
		{
			Run_Goal(kind, why, sizeof(why));
		}
		FormatEx(text, sizeof(text), "%s run: %s", g_sRunNames[kind], why);
		menu.AddItem(g_sRunIds[kind], text, ok ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	}
}

/** A switched-on Civilian or Defend the Fort run on a map without room for it: greyed out, with the reason. */
static void Run_MenuWhyNot(Menu menu, int kind, const char[] why)
{
	if ((kind != RUN_CIVILIAN && kind != RUN_FORT) || g_cvRunOn[kind] == null || !g_cvRunOn[kind].BoolValue)
	{
		return;
	}
	char text[96];
	FormatEx(text, sizeof(text), "%s run: %s", g_sRunNames[kind], why);
	menu.AddItem(g_sRunIds[kind], text, ITEMDRAW_DISABLED);
}

static void Run_Goal(int kind, char[] goal, int maxlen)
{
	switch (kind)
	{
		case RUN_ESCORT: strcopy(goal, maxlen, "walk the Civilian to the robots' side");
		case RUN_RAID: strcopy(goal, maxlen, "capture the points on the robots' side");
		case RUN_CIVILIAN: strcopy(goal, maxlen, "keep 3 friendly Engineers alive");
		case RUN_FORT: strcopy(goal, maxlen, "keep the fort by the bomb hatch standing");
		default: strcopy(goal, maxlen, "destroy the robot sentries");
	}
}

/** menu.sp, before a vote or an admin's switch: false (and the reason in chat) when the run cannot start. */
bool Run_CanPick(int client, const char[] id)
{
	int kind = Run_KindOf(id);
	if (kind == RUN_NONE)
	{
		return true;
	}
	char why[64];
	if (!Run_Available(kind, why, sizeof(why)))
	{
		Titan_PrintToChat(client, "%s cannot start: %s.", g_sRunNames[kind], why);
		return false;
	}
	if (!Mission_BetweenWaves())
	{
		Titan_PrintToChat(client, "A run can start only between waves.");
		return false;
	}
	return true;
}
