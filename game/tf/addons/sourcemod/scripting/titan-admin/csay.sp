// titan-admin: sm_csay that stays on screen (#1099). Stock basechat sends the centre text once, and TF2
// clears it about half a second later, before players can read it. This listener answers sm_csay (and
// !csay) before basechat does: the same "Name: message" centre text, sent again every CSAY_REPEAT
// seconds for CSAY_SECONDS, so it stays up while players read it. A newer sm_csay replaces it.
// Who may use it stays basechat's rule (ADMFLAG_CHAT, or an "sm_csay" override), so does the log line.

#define CSAY_SECONDS 6.0
#define CSAY_REPEAT  0.25

static char s_sCsayLine[MAXPLAYERS + 1][256];
static int s_iCsayUser[MAXPLAYERS + 1];
static int s_iCsayRun;
static float s_fCsayUntil;

void Csay_Init()
{
	AddCommandListener(Listener_Csay, "sm_csay");
}

public Action Listener_Csay(int client, const char[] command, int argc)
{
	// Without access or a message, basechat gives its own refusal or usage line.
	if (argc < 1 || !CheckCommandAccess(client, "sm_csay", ADMFLAG_CHAT))
	{
		return Plugin_Continue;
	}
	char text[192], name[MAX_NAME_LENGTH];
	GetCmdArgString(text, sizeof(text));
	for (int i = 1; i <= MaxClients; i++)
	{
		s_iCsayUser[i] = 0;
		if (IsClientInGame(i) && !IsFakeClient(i))
		{
			// The admin's name, or "ADMIN" under sm_show_activity, as basechat writes it.
			FormatActivitySource(client, i, name, sizeof(name));
			FormatEx(s_sCsayLine[i], sizeof(s_sCsayLine[]), "%s: %s", name, text);
			s_iCsayUser[i] = GetClientUserId(i);
		}
	}
	s_fCsayUntil = GetEngineTime() + CSAY_SECONDS;
	Csay_Show();
	CreateTimer(CSAY_REPEAT, Timer_Csay, ++s_iCsayRun, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	LogAction(client, -1, "\"%L\" triggered sm_csay (text %s)", client, text);
	return Plugin_Stop;
}

public Action Timer_Csay(Handle timer, int run)
{
	if (run != s_iCsayRun || GetEngineTime() >= s_fCsayUntil)
	{
		return Plugin_Stop;
	}
	Csay_Show();
	return Plugin_Continue;
}

/** The centre text again, for each player who was there when it was sent. */
static void Csay_Show()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (s_iCsayUser[i] != 0 && GetClientOfUserId(s_iCsayUser[i]) == i)
		{
			PrintCenterText(i, "%s", s_sCsayLine[i]);
		}
	}
}
