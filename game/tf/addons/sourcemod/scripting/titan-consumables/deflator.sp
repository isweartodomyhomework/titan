// titan-consumables: the Deflator (titantf/titan#1062). Every living player
// gets a tiny head (DEFLATOR_HEAD_SCALE) for DEFLATOR_DURATION seconds,
// written each frame by Player_OnGameFrame like the Inflatable Head (the
// engine resets it). Inflatable Head owners are deflated too and get their big
// head back after. Looks only: hitboxes do not change. Refused (not spent)
// while one runs, while the Big Heads shared cheat code is on, and during the
// server cooldown (titan_consumables_deflator_cooldown, from the start of the
// last one). Ends with the map. Off in MvM, Attack on Teufort and Dodgeball
// (Slots_ModeAllows).

#define DEFLATOR_DURATION 60.0
#define DEFLATOR_BIGHEADS "bigheads" // titan-cheats' key of Big Heads (g_sCheatKeys)

static int s_iDeflatorAt;      // GetTime() of the last start on this server (0 = never)
static int s_iDeflatorSerial;  // ends only the run its timer was made for
static int s_iBigHeadsUntil;   // a Big Heads code seen in a store.use result on this server

void Deflator_OnMapStart()
{
	g_bDeflating = false; // the end timer died with the map
	s_iDeflatorSerial++;
}

static int Deflator_Now()
{
	return g_bApi ? TitanAPI_Now() : GetTime();
}

/** Seconds until anyone on this server can use a Deflator again (0 = now). */
static int Deflator_CooldownLeft()
{
	if (s_iDeflatorAt == 0)
	{
		return 0;
	}
	int left = s_iDeflatorAt + g_cvDeflatorCooldown.IntValue - GetTime();
	return left > 0 ? left : 0;
}

/**
 * The Big Heads shared code is on here: titan-cheats' server section
 * `cheats.shared` (bootstrap) or a `store.use` result of this map.
 */
static bool Deflator_BigHeadsOn()
{
	int now = Deflator_Now();
	if (s_iBigHeadsUntil > now)
	{
		return true;
	}
	if (!g_bApi)
	{
		return false;
	}
	char key[32];
	int until = 0;
	return TitanAPI_GetServerString("cheats.shared.key", key, sizeof(key)) && StrEqual(key, DEFLATOR_BIGHEADS)
		&& TitanAPI_GetServerInt("cheats.shared.expiresAt", until) && until > now;
}

/** `store.use` results (TitanAPI_OnEventResult): follow the shared cheat codes of this server. */
void Deflator_OnUseResult(TitanEventStatus status, JSONObject result)
{
	if ((status != TitanEvent_Applied && status != TitanEvent_Duplicate) || result == null || !result.HasKey("cheat"))
	{
		return;
	}
	JSONObject cheat = view_as<JSONObject>(result.Get("cheat"));
	if (cheat == null)
	{
		return;
	}
	char key[32], kind[16];
	cheat.GetString("key", key, sizeof(key));
	cheat.GetString("kind", kind, sizeof(kind));
	int until = cheat.GetInt("expiresAt");
	delete cheat;
	if (!StrEqual(key, DEFLATOR_BIGHEADS))
	{
		if (StrEqual(kind, "shared"))
		{
			s_iBigHeadsUntil = 0; // another shared code took the server's slot
		}
		return;
	}
	if (until > s_iBigHeadsUntil)
	{
		s_iBigHeadsUntil = until;
	}
	if (g_bDeflating && Deflator_BigHeadsOn())
	{
		Deflator_End("Big Heads started");
	}
}

/** Refusals before the consume: the Deflator is not spent. */
bool Deflator_CheckUsable(int client)
{
	if (g_bDeflating)
	{
		Titan_PrintPlain(client, "\x07FF4040A Deflator is already running. The item was not consumed.");
	}
	else if (Deflator_BigHeadsOn())
	{
		Titan_PrintPlain(client, "\x07FF4040The Big Heads cheat code is on. The item was not consumed.");
	}
	else if (Deflator_CooldownLeft() > 0)
	{
		int minutes = (Deflator_CooldownLeft() + 59) / 60;
		Titan_PrintPlain(client, "\x07FF4040A Deflator was used recently. The next one is ready in %d minute%s. The item was not consumed.",
			minutes, minutes == 1 ? "" : "s");
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: tiny heads for everyone. False = refund. */
bool Deflator_Apply(int client)
{
	if (g_bDeflating || Deflator_BigHeadsOn() || Deflator_CooldownLeft() > 0)
	{
		return false;
	}
	g_bDeflating = true;
	s_iDeflatorAt = GetTime();
	s_iDeflatorSerial++;
	CreateTimer(DEFLATOR_DURATION, Timer_DeflatorEnds, s_iDeflatorSerial, TIMER_FLAG_NO_MAPCHANGE);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x07008EC1Deflator\x01: tiny heads for everyone for 60 seconds!", name);
	LogMessage("Deflator: %L shrank every head for %.0f seconds", client, DEFLATOR_DURATION);
	return true;
}

public Action Timer_DeflatorEnds(Handle timer, int serial)
{
	if (g_bDeflating && serial == s_iDeflatorSerial)
	{
		Deflator_End("time up");
	}
	return Plugin_Stop;
}

/** Heads back: normal size now; Inflatable Head owners are written big again next frame. */
static void Deflator_End(const char[] why)
{
	g_bDeflating = false;
	s_iDeflatorSerial++;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && IsPlayerAlive(client) && g_flHeadScale[client] <= 1.0)
		{
			SetEntPropFloat(client, Prop_Send, "m_flHeadScale", 1.0);
		}
	}
	Titan_PrintPlainAll("The \x07008EC1Deflator\x01 wore off: heads are back to normal.");
	LogMessage("Deflator: ended (%s)", why);
}
