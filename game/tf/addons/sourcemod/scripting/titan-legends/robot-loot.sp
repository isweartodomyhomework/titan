// titan-legends: robot loot (#863). Right after `legend.killed` (fight.sp),
// a killed legend robot is reported as `legend.loot` {legendId, life,
// hitters}: the scored damage each human still on the server dealt to that
// robot (fight.sp's per-player count, the HUD's "Your damage"). The API rolls
// the legend's loot for each hitter over its floor, grants it and answers
// each player's drops; each player gets their own line in chat. `life` names
// the robot on this server (kill time and the bot's user id), so a repeat
// pays nothing. The floors, odds and caps are the API's (docs/game/LEGENDS.md).
// The loot for beating the whole legend is paid by the API after the final
// blow and needs nothing from here.
// A Legend Egg's robot (#1075) drops its loot like any other, under the same
// per-life and daily limits; the API's answer is logged for the egg.

#define ROBOTLOOT_HITTERS_MAX 64

static bool s_bLootPending;
static char s_sLootLegend[32];
static char s_sLootLife[64];
static int s_iLootUserId[ROBOTLOOT_HITTERS_MAX];
static int s_iLootDamage[ROBOTLOOT_HITTERS_MAX];
static int s_iLootCount;
static bool s_bLootEgg;

void RobotLoot_Start()
{
	// Pre: runs before Fight_OnPlayerDeath clears the legend (g_iBoss, g_Boss).
	HookEvent("player_death", RobotLoot_OnPlayerDeath, EventHookMode_Pre);
}

/** The legend robot died: keep who hit it, sent next frame (after `legend.killed`). */
public Action RobotLoot_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int userId = event.GetInt("userid");
	if (!g_bApi || g_iBoss == 0 || userId != g_iBossUserId || (event.GetInt("death_flags") & 32)
		|| g_iBossDamageOf != g_iBossUserId || !Legends_IsObjectId(g_Boss.id) || !Legends_DropsLoot())
	{
		return Plugin_Continue;
	}
	int count = 0;
	for (int client = 1; client <= MaxClients && count < ROBOTLOOT_HITTERS_MAX; client++)
	{
		if (g_iBossDamage[client] > 0 && Legends_IsHuman(client))
		{
			s_iLootUserId[count] = GetClientUserId(client);
			s_iLootDamage[count] = g_iBossRobotHealth > 0 && g_iBossDamage[client] > g_iBossRobotHealth
				? g_iBossRobotHealth : g_iBossDamage[client];
			count++;
		}
	}
	if (count == 0)
	{
		return Plugin_Continue;
	}
	s_iLootCount = count;
	strcopy(s_sLootLegend, sizeof(s_sLootLegend), g_Boss.id);
	s_bLootEgg = Legends_IsEggBoss();
	FormatEx(s_sLootLife, sizeof(s_sLootLife), "%d-%d", GetTime(), userId);
	if (!s_bLootPending)
	{
		s_bLootPending = true;
		RequestFrame(RobotLoot_Send);
	}
	return Plugin_Continue;
}

public void RobotLoot_Send(any unused)
{
	s_bLootPending = false;
	if (!g_bApi || s_iLootCount == 0)
	{
		return;
	}
	JSONArray hitters = new JSONArray();
	char steamId[32];
	for (int i = 0; i < s_iLootCount; i++)
	{
		int client = GetClientOfUserId(s_iLootUserId[i]);
		if (client == 0 || !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
		{
			continue;
		}
		JSONObject row = new JSONObject();
		row.SetInt("damage", s_iLootDamage[i]);
		row.SetString("steamId", steamId);
		hitters.Push(row);
		delete row;
	}
	s_iLootCount = 0;
	if (hitters.Length == 0)
	{
		delete hitters;
		return;
	}
	int count = hitters.Length;
	JSONObject payload = new JSONObject();
	payload.Set("hitters", hitters);
	delete hitters;
	payload.SetString("legendId", s_sLootLegend);
	payload.SetString("life", s_sLootLife);
	if (s_bLootEgg)
	{
		LogMessage("Legend egg loot: legend.loot sent for legend %s life %s, %d hitters", s_sLootLegend, s_sLootLife, count);
	}
	TitanAPI_EmitWithCallback(0, TITAN_EV_LEGEND_LOOT, payload, TITAN_EV_LEGEND_LOOT_FLAGS, RobotLoot_OnResult, s_bLootEgg);
	delete payload;
}

/** Each player's drops, in their own chat (the API's plain line, sanitized). */
public void RobotLoot_OnResult(TitanEventStatus status, const char[] eventId, const char[] code, JSONObject result, any data)
{
	if (data)
	{
		// The egg's loot path: what the API answered (drops, or a limit such as the daily cap).
		LogMessage("Legend egg loot: legend.loot %s status %d code %s", eventId, status, code[0] != '\0' ? code : "-");
	}
	if (status != TitanEvent_Applied || result == null || !result.HasKey("players") || result.IsNull("players"))
	{
		return;
	}
	JSONArray players = view_as<JSONArray>(result.Get("players"));
	if (players == null)
	{
		return;
	}
	char steamId[32], text[256];
	for (int i = 0; i < players.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(players.Get(i));
		if (row == null)
		{
			continue;
		}
		steamId[0] = '\0';
		text[0] = '\0';
		if (row.HasKey("steamId") && !row.IsNull("steamId"))
		{
			row.GetString("steamId", steamId, sizeof(steamId));
		}
		if (row.HasKey("text") && !row.IsNull("text"))
		{
			row.GetString("text", text, sizeof(text));
		}
		delete row;
		int client = steamId[0] != '\0' ? TitanAPI_FindClientBySteamId64(steamId) : 0;
		if (client > 0 && text[0] != '\0')
		{
			TitanAPI_SanitizeRemoteText(text, sizeof(text));
			PrintToChat(client, "\x07FFD700[Legends]\x01 %s", text);
		}
	}
	delete players;
}
