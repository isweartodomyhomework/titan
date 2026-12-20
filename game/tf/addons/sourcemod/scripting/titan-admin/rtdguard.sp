// titan-admin: staff cannot force an RTD perk that the server turned off (#728).
// RTD 2.5.5 skips the perks in `sm_rtd2_disabled` when a player rolls, but
// `sm_forcertd` (chat `!forcertd`) still applies them. A forced Frozen loops
// without end when the frozen player is hit and floods the error log, so the
// command is refused when its perk query names a disabled perk.
//
// RTD also finds a perk by its tags and id, so a query that does not spell
// the token ("freeze" finds Frozen) passed the name check (#135). RTD's own
// RTD2_CanForcePerk forward gets the perk that the query found: a perk that
// is not enabled is refused there, whatever the query was. RTD calls it for
// a player who forces (`!forcertd`, RTD2_Force), not for the server console,
// so the Pocket RTD item (a random roll from the console) is not touched.

// From RTD 2.5.5 scripting/include/rtd2.inc (RTDPerkProp), without the include:
// titan-admin also runs where RTD is not loaded, so these natives are optional.
#define RTDGUARD_PROP_NAME 0
#define RTDGUARD_PROP_ENABLED 13
native any RTD2_GetPerkAny(int perk, int prop);
native void RTD2_GetPerkString(int perk, int prop, char[] buffer, int length);

void RtdGuard_Init()
{
	AddCommandListener(RtdGuard_OnForce, "sm_forcertd");
}

void RtdGuard_AskPluginLoad()
{
	MarkNativeAsOptional("RTD2_GetPerkAny");
	MarkNativeAsOptional("RTD2_GetPerkString");
}

// RTD 2.5.5 forward: Plugin_Continue lets the force go on, anything else stops it.
public Action RTD2_CanForcePerk(int client, int target, int perk)
{
	if (GetFeatureStatus(FeatureType_Native, "RTD2_GetPerkAny") != FeatureStatus_Available
		|| RTD2_GetPerkAny(perk, RTDGUARD_PROP_ENABLED))
	{
		return Plugin_Continue;
	}
	char name[64];
	if (GetFeatureStatus(FeatureType_Native, "RTD2_GetPerkString") == FeatureStatus_Available)
	{
		RTD2_GetPerkString(perk, RTDGUARD_PROP_NAME, name, sizeof(name));
	}
	if (name[0] == '\0')
	{
		strcopy(name, sizeof(name), "that perk");
	}
	if (1 <= client <= MaxClients && IsClientInGame(client))
	{
		PrintToChat(client, "%sThe RTD perk \"%s\" is turned off on this server.", TITAN_CHAT_TAG, name);
	}
	LogMessage("Refused forcing the disabled RTD perk %s from %L on %L", name, client, target);
	return Plugin_Handled;
}

public Action RtdGuard_OnForce(int client, const char[] command, int argc)
{
	if (argc < 2)
	{
		return Plugin_Continue;
	}
	ConVar disabled = FindConVar("sm_rtd2_disabled");
	if (disabled == null)
	{
		return Plugin_Continue;
	}
	char list[256], query[64];
	disabled.GetString(list, sizeof(list));
	GetCmdArg(2, query, sizeof(query));
	if (!RtdGuard_IsDisabled(list, query))
	{
		return Plugin_Continue;
	}
	ReplyToCommand(client, "%sThe RTD perk \"%s\" is turned off on this server.", TITAN_CHAT_TAG, query);
	LogMessage("Refused sm_forcertd %s from %L: the perk is in sm_rtd2_disabled", query, client);
	return Plugin_Handled;
}

/**
 * True when the perk query names a perk of the comma list: the same token, a
 * part of a token (3 letters or more, as RTD matches names), or a query that
 * contains a token.
 */
stock bool RtdGuard_IsDisabled(const char[] list, const char[] query)
{
	char tokens[32][32];
	int count = ExplodeString(list, ",", tokens, sizeof(tokens), sizeof(tokens[]));
	char needle[64];
	strcopy(needle, sizeof(needle), query);
	TrimString(needle);
	int length = strlen(needle);
	if (length == 0)
	{
		return false;
	}
	for (int i = 0; i < count; i++)
	{
		TrimString(tokens[i]);
		if (tokens[i][0] == '\0')
		{
			continue;
		}
		if (StrEqual(tokens[i], needle, false)
			|| (length >= 3 && StrContains(tokens[i], needle, false) != -1)
			|| StrContains(needle, tokens[i], false) != -1)
		{
			return true;
		}
	}
	return false;
}
