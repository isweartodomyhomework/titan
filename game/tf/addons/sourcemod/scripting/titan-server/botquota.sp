// titan-server: bot quota guard (titantf/titan#824).
// When every client slot is taken, the TF2 bot manager can still want one more
// quota bot (for example while a bot sits in spectator): it then calls
// CreateFakeClient four times a second, which fails each time and floods the
// log with "CreatePlayerBot: Unable to create bot". While the server is full and
// tf_bot_quota asks for more bots than there are players on RED and BLU, this
// holds tf_bot_quota at the count that adds nothing, and puts the wanted value
// back as soon as a slot frees up. Any other change of tf_bot_quota (a map
// config, a mode plugin, staff) drops the hold. MvM runs its own bots: skipped.

ConVar g_cvBotQuota;
ConVar g_cvBotQuotaMode;
int g_BotQuotaWanted = -1;      // value to put back, -1 = not holding
bool g_bBotQuotaSelf;           // tf_bot_quota is being changed by this file
bool g_bBotQuotaLogged;         // first hold of this map logged

void BotQuota_Init()
{
	g_cvBotQuota = FindConVar("tf_bot_quota");
	g_cvBotQuotaMode = FindConVar("tf_bot_quota_mode");
	if (g_cvBotQuota == null || g_cvBotQuotaMode == null)
	{
		return;
	}
	g_cvBotQuota.AddChangeHook(BotQuota_OnQuotaChanged);
	LogMessage("Bot quota guard on: tf_bot_quota is held while every slot is taken (#824)");
}

void BotQuota_OnMapStart()
{
	g_BotQuotaWanted = -1;
	g_bBotQuotaLogged = false;
	if (g_cvBotQuota != null)
	{
		CreateTimer(1.0, Timer_BotQuota, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

void BotQuota_OnMapEnd()
{
	BotQuota_Release();
}

void BotQuota_OnPluginEnd()
{
	BotQuota_Release();
}

public void BotQuota_OnQuotaChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	if (!g_bBotQuotaSelf)
	{
		g_BotQuotaWanted = -1;
	}
}

static void BotQuota_Set(int value)
{
	if (g_cvBotQuota.IntValue == value)
	{
		return;
	}
	g_bBotQuotaSelf = true;
	g_cvBotQuota.IntValue = value;
	g_bBotQuotaSelf = false;
}

static void BotQuota_Release()
{
	if (g_cvBotQuota == null || g_BotQuotaWanted < 0)
	{
		return;
	}
	int wanted = g_BotQuotaWanted;
	g_BotQuotaWanted = -1;
	BotQuota_Set(wanted);
}

public Action Timer_BotQuota(Handle timer)
{
	if (GameRules_GetProp("m_bPlayingMannVsMachine") != 0)
	{
		BotQuota_Release();
		return Plugin_Continue;
	}
	char mode[16];
	g_cvBotQuotaMode.GetString(mode, sizeof(mode));
	bool fill = StrEqual(mode, "fill", false);
	if (!fill && !StrEqual(mode, "normal", false))
	{
		BotQuota_Release();
		return Plugin_Continue;
	}

	int used;
	int onTeams;
	int bots;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientConnected(client))
		{
			continue;
		}
		used++;
		if (!IsClientInGame(client) || IsClientSourceTV(client) || IsClientReplay(client))
		{
			continue;
		}
		int team = GetClientTeam(client);
		if (team != 2 && team != 3)
		{
			continue;
		}
		onTeams++;
		if (IsFakeClient(client))
		{
			bots++;
		}
	}
	// Fill counts every player on RED/BLU toward the quota, normal only the bots.
	// At this value the bot manager neither adds nor kicks a bot.
	int hold = fill ? onTeams : bots;
	bool full = used >= MaxClients;

	if (g_BotQuotaWanted < 0)
	{
		int quota = g_cvBotQuota.IntValue;
		if (!full || quota <= hold)
		{
			return Plugin_Continue;
		}
		g_BotQuotaWanted = quota;
		BotQuota_Set(hold);
		if (!g_bBotQuotaLogged)
		{
			g_bBotQuotaLogged = true;
			LogMessage("Server full (%d/%d slots): holding tf_bot_quota at %d (wanted %d) so the bot manager stops failing to add bots (#824)",
				used, MaxClients, hold, quota);
		}
		return Plugin_Continue;
	}

	if (!full || hold >= g_BotQuotaWanted)
	{
		BotQuota_Release();
		return Plugin_Continue;
	}
	BotQuota_Set(hold);
	return Plugin_Continue;
}
