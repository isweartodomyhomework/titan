// titan-legends: the community target line (#871). `GET /legends` (poll.sp)
// answers the running turn of the rotation as `target` (the API's schedule,
// no second copy of it here) and its clock as `now`. Each player sees
// "Community target: Legend IV · <name>, next in 2h 13m: Legend V · <name>."
// on their first spawn of every map, and everyone in a team sees it again
// when the next turn takes over. Nothing while the hunt is over.

#define TARGET_TELL_DELAY 2.0

static int s_iTargetEndsAt;
static int s_iTargetSlot;
static bool s_bTargetDefeated;
static char s_sTargetTitle[128];
static char s_sTargetNext[128];
/** The API's clock minus this server's (seconds). */
static int s_iTargetClockOffset;
/** User id each client slot was told the target as, this map. */
static int s_iTargetToldUserId[MAXPLAYERS + 1];

void Target_Init()
{
	HookEvent("player_spawn", Target_OnPlayerSpawn);
}

void Target_OnMapStart()
{
	for (int i = 0; i <= MaxClients; i++)
	{
		s_iTargetToldUserId[i] = 0;
	}
}

/** Read `target` and `now` from a `GET /legends` answer. */
void Target_Read(JSONObject root)
{
	if (root.HasKey("now") && !root.IsNull("now"))
	{
		s_iTargetClockOffset = root.GetInt("now") - GetTime();
	}
	if (!root.HasKey("target") || root.IsNull("target"))
	{
		s_iTargetEndsAt = 0;
		return;
	}
	JSONObject target = view_as<JSONObject>(root.Get("target"));
	if (target == null)
	{
		return;
	}
	int endsAt = target.GetInt("endsAt");
	s_iTargetSlot = target.GetInt("slot");
	s_bTargetDefeated = target.HasKey("defeated") && !target.IsNull("defeated") && target.GetBool("defeated");
	Target_ReadTitle(target, s_sTargetTitle, sizeof(s_sTargetTitle));
	s_sTargetNext[0] = '\0';
	if (target.HasKey("next") && !target.IsNull("next"))
	{
		JSONObject next = view_as<JSONObject>(target.Get("next"));
		if (next != null)
		{
			Target_ReadTitle(next, s_sTargetNext, sizeof(s_sTargetNext));
			delete next;
		}
	}
	delete target;
	bool newTurn = LegendTarget_IsNewTurn(s_iTargetEndsAt, endsAt);
	s_iTargetEndsAt = endsAt;
	if (!newTurn)
	{
		return;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iTargetToldUserId[client] = 0;
		if (Legends_IsHuman(client) && GetClientTeam(client) > 1)
		{
			s_iTargetToldUserId[client] = GetClientUserId(client);
			Target_Tell(client);
		}
	}
}

/** "Legend IV · Name" from a target row ({numeral, name}), sanitized. */
static void Target_ReadTitle(JSONObject row, char[] out, int maxlen)
{
	char numeral[8], name[96];
	if (row.HasKey("numeral") && !row.IsNull("numeral"))
	{
		row.GetString("numeral", numeral, sizeof(numeral));
	}
	if (row.HasKey("name") && !row.IsNull("name"))
	{
		row.GetString("name", name, sizeof(name));
	}
	TitanAPI_SanitizeRemoteText(numeral, sizeof(numeral));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	FormatEx(out, maxlen, "Legend %s · %s", numeral, name);
}

public void Target_OnPlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int userId = event.GetInt("userid");
	int client = GetClientOfUserId(userId);
	if (s_iTargetEndsAt == 0 || !Legends_IsHuman(client) || s_iTargetToldUserId[client] == userId)
	{
		return;
	}
	s_iTargetToldUserId[client] = userId;
	CreateTimer(TARGET_TELL_DELAY, Timer_TargetTell, userId, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_TargetTell(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (Legends_IsHuman(client))
	{
		Target_Tell(client);
	}
	return Plugin_Stop;
}

static void Target_Tell(int client)
{
	int left = s_iTargetEndsAt - (GetTime() + s_iTargetClockOffset);
	if (s_iTargetEndsAt == 0 || left <= 0)
	{
		return;
	}
	char color[8], leftText[32];
	strcopy(color, sizeof(color), "FFD700");
	for (int i = 0; i < g_iLegendCount; i++)
	{
		if (g_Legends[i].slot == s_iTargetSlot)
		{
			Legends_TeamColor(g_Legends[i], color, sizeof(color));
			break;
		}
	}
	LegendTarget_FormatLeft(left, leftText, sizeof(leftText));
	if (s_sTargetNext[0] != '\0')
	{
		PrintToChat(client, "\x07FFD700[Legends]\x01 Community target: \x07%s%s\x01%s, next in %s: %s.",
			color, s_sTargetTitle, s_bTargetDefeated ? " (defeated)" : "", leftText, s_sTargetNext);
	}
	else
	{
		PrintToChat(client, "\x07FFD700[Legends]\x01 Community target: \x07%s%s\x01%s, next in %s.",
			color, s_sTargetTitle, s_bTargetDefeated ? " (defeated)" : "", leftText);
	}
}
