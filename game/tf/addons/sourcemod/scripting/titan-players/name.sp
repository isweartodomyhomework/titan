// titan-players: name-change sync (legacy titan/event.sp:1204, row 174).
// A Steam name change is sent as `players.name` (clan tags masked, the
// "AFK | " tag of the idle handler removed). Changes are coalesced: only the
// last name of a 5 s window is sent; the server keeps the newest by occurredAt.

static char g_sSynced[MAXPLAYERS + 1][MAX_NAME_LENGTH];
static char g_sPending[MAXPLAYERS + 1][MAX_NAME_LENGTH];
static Handle g_hNameTimer[MAXPLAYERS + 1];

void Name_Init()
{
	HookEvent("player_changename", Event_ChangeName, EventHookMode_Post);
	HookUserMessage(GetUserMessageId("SayText2"), Hook_NameChangeLine, true);
}

/**
 * The game prints "* X changed name to AFK | X" when the idle handler adds the
 * AFK tag, and the reverse when it goes. Those two lines are hidden; a real
 * name change still shows (#747).
 */
public Action Hook_NameChangeLine(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	msg.ReadByte();
	msg.ReadByte();
	char format[32];
	msg.ReadString(format, sizeof(format));
	if (StrContains(format, "Name_Change") == -1)
	{
		return Plugin_Continue;
	}
	char from[MAX_NAME_LENGTH], to[MAX_NAME_LENGTH];
	msg.ReadString(from, sizeof(from));
	msg.ReadString(to, sizeof(to));
	if (StrContains(from, AFK_PREFIX) != 0 && StrContains(to, AFK_PREFIX) != 0)
	{
		return Plugin_Continue;
	}
	Name_Clean(from, sizeof(from));
	Name_Clean(to, sizeof(to));
	return StrEqual(from, to) ? Plugin_Handled : Plugin_Continue;
}

void Name_OnDisconnect(int client)
{
	g_sSynced[client][0] = '\0';
	g_sPending[client][0] = '\0';
	if (g_hNameTimer[client] != null)
	{
		KillTimer(g_hNameTimer[client]);
		g_hNameTimer[client] = null;
	}
}

static void Name_Clean(char[] name, int maxlen)
{
	ReplaceString(name, maxlen, AFK_PREFIX, "");
	TrimString(name);
}

/** The name sent with session.start is the baseline (no event for it). */
void Name_OnPlayerLoaded(int client)
{
	if (g_sSynced[client][0] == '\0')
	{
		GetClientName(client, g_sSynced[client], sizeof(g_sSynced[]));
		Name_Clean(g_sSynced[client], sizeof(g_sSynced[]));
	}
}

public void Event_ChangeName(Event event, const char[] eventName, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (!Players_IsHuman(client))
	{
		return;
	}
	char name[MAX_NAME_LENGTH];
	event.GetString("newname", name, sizeof(name));
	Name_Clean(name, sizeof(name));
	if (name[0] == '\0' || StrEqual(name, g_sSynced[client]))
	{
		g_sPending[client][0] = '\0';
		return;
	}
	strcopy(g_sPending[client], sizeof(g_sPending[]), name);
	if (g_hNameTimer[client] == null)
	{
		g_hNameTimer[client] = CreateTimer(5.0, Timer_SyncName, GetClientUserId(client));
	}
}

public Action Timer_SyncName(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0)
	{
		return Plugin_Stop;
	}
	g_hNameTimer[client] = null;
	if (g_sPending[client][0] == '\0' || !g_bApi)
	{
		return Plugin_Stop;
	}
	JSONObject payload = new JSONObject();
	payload.SetString("name", g_sPending[client]);
	if (TitanAPI_Emit(client, TITAN_EV_PLAYERS_NAME, payload, TITAN_EV_PLAYERS_NAME_FLAGS))
	{
		strcopy(g_sSynced[client], sizeof(g_sSynced[]), g_sPending[client]);
		LogMessage("%L was renamed to %s.", client, g_sPending[client]);
	}
	delete payload;
	g_sPending[client][0] = '\0';
	return Plugin_Stop;
}
