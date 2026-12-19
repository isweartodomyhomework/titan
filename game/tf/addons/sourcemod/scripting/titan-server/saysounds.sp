// titan-server: unlimited saysounds for everyone (#334). Off by default, so the
// Say Sounds plugin keeps its normal limits. For an event, staff with the convar
// flag type `sm_cvar titan_saysounds_unlimited 1` (or a server sets it in
// server.cfg): the per-player sound limit (sm_saysoundhe_sound_limit) and the
// separate limit of flagged players (sm_saysoundhe_flags_limit) become 0, which
// the plugin reads as unlimited. The time between sounds still applies, so this
// lifts the count, not the spam guard. Back to 0 restores the limit that was set
// before. The value lasts across map changes until it is changed or the server
// restarts; every switch is announced in chat.

#define SAYSOUNDS_FLAGS_LIMIT 15

static ConVar g_cvSaysoundsUnlimited;
static char g_sSaysoundLimit[16];
static bool g_bSaysoundLimitSaved;

void Saysounds_Init()
{
	g_cvSaysoundsUnlimited = CreateConVar("titan_saysounds_unlimited", "0",
		"1 = no saysound limit for anyone (events); 0 = the limits of the Say Sounds plugin.", _, true, 0.0, true, 1.0);
	g_cvSaysoundsUnlimited.AddChangeHook(Saysounds_OnChanged);
}

public void Saysounds_OnChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	if ((StringToInt(oldValue) != 0) == convar.BoolValue)
	{
		return;
	}
	Saysounds_Apply();
	if (convar.BoolValue)
	{
		Titan_PrintToChatAll("Saysounds are unlimited for everyone for now.");
	}
	else
	{
		Titan_PrintToChatAll("Saysounds have their normal limit again.");
	}
}

/** From Cvars_OnConfigsExecuted on every map, and on every switch: the limits, or none while the toggle is on. */
void Saysounds_Apply()
{
	ConVar limit = FindConVar("sm_saysoundhe_sound_limit");
	ConVar flagsLimit = FindConVar("sm_saysoundhe_flags_limit");
	bool unlimited = g_cvSaysoundsUnlimited.BoolValue;
	if (limit != null)
	{
		if (unlimited)
		{
			if (!g_bSaysoundLimitSaved && limit.IntValue != 0)
			{
				limit.GetString(g_sSaysoundLimit, sizeof(g_sSaysoundLimit));
				g_bSaysoundLimitSaved = true;
			}
			limit.SetInt(0, true, true);
		}
		else if (g_bSaysoundLimitSaved)
		{
			limit.SetString(g_sSaysoundLimit, true, true);
			g_bSaysoundLimitSaved = false;
		}
	}
	if (flagsLimit != null)
	{
		flagsLimit.SetInt(unlimited ? 0 : SAYSOUNDS_FLAGS_LIMIT, true, true);
	}
}
