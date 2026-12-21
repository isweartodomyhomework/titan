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
 * name change still shows (#747). Bot renames (Legends, side quest NPCs, the
 * chat bots) and a Legend title put on or taken off a player are hidden too
 * (#1205).
 */
public Action Hook_NameChangeLine(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	int author = msg.ReadByte();
	msg.ReadByte();
	char format[32];
	msg.ReadString(format, sizeof(format));
	if (StrContains(format, "Name_Change") == -1)
	{
		return Plugin_Continue;
	}
	if (author > 0 && author <= MaxClients && IsClientInGame(author) && IsFakeClient(author))
	{
		return Plugin_Handled;
	}
	char from[MAX_NAME_LENGTH], to[MAX_NAME_LENGTH];
	msg.ReadString(from, sizeof(from));
	msg.ReadString(to, sizeof(to));
	if (Name_IsLegendTitle(from) || Name_IsLegendTitle(to))
	{
		return Plugin_Handled;
	}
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

/** A Legends title, "Legend IV · Name" (titan-legends Legends_Title). */
static bool Name_IsLegendTitle(const char[] name)
{
	return StrContains(name, "Legend ") == 0 && StrContains(name, " · ") != -1;
}

static void Name_Clean(char[] name, int maxlen)
{
	ReplaceString(name, maxlen, AFK_PREFIX, "");
	Name_DropInvalidUtf8(name);
	TrimString(name);
}

/**
 * Drop every byte that is not part of a whole, valid UTF-8 character. A name
 * cut at the buffer end or with stray bytes can not go into JSON: SetString
 * then fails and `players.name` went out with no name (#825).
 */
static void Name_DropInvalidUtf8(char[] name)
{
	int read = 0;
	int write = 0;
	while (name[read] != '\0')
	{
		int len = Name_Utf8Length(name, read);
		if (len == 0)
		{
			read++;
			continue;
		}
		for (int i = 0; i < len; i++)
		{
			name[write] = name[read];
			write++;
			read++;
		}
	}
	name[write] = '\0';
}

/** Bytes of the valid UTF-8 character at `at`, or 0 when it is not one. */
static int Name_Utf8Length(const char[] text, int at)
{
	int c = text[at] & 0xFF;
	if (c < 0x80)
	{
		return 1;
	}
	int len = 0;
	int low = 0x80;
	int high = 0xBF;
	if (c >= 0xC2 && c <= 0xDF)
	{
		len = 2;
	}
	else if (c >= 0xE0 && c <= 0xEF)
	{
		len = 3;
		// No overlong forms and no UTF-16 surrogates.
		if (c == 0xE0)
		{
			low = 0xA0;
		}
		else if (c == 0xED)
		{
			high = 0x9F;
		}
	}
	else if (c >= 0xF0 && c <= 0xF4)
	{
		len = 4;
		// No overlong forms and nothing above U+10FFFF.
		if (c == 0xF0)
		{
			low = 0x90;
		}
		else if (c == 0xF4)
		{
			high = 0x8F;
		}
	}
	else
	{
		return 0;
	}
	int second = text[at + 1] & 0xFF;
	if (second < low || second > high)
	{
		return 0;
	}
	for (int i = 2; i < len; i++)
	{
		if ((text[at + i] & 0xC0) != 0x80)
		{
			return 0;
		}
	}
	return len;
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
	// Never send the event without its name: the API rejects it (#825).
	if (payload.SetString("name", g_sPending[client])
		&& TitanAPI_Emit(client, TITAN_EV_PLAYERS_NAME, payload, TITAN_EV_PLAYERS_NAME_FLAGS))
	{
		strcopy(g_sSynced[client], sizeof(g_sSynced[]), g_sPending[client]);
		LogMessage("%L was renamed to %s.", client, g_sPending[client]);
	}
	delete payload;
	g_sPending[client][0] = '\0';
	return Plugin_Stop;
}
