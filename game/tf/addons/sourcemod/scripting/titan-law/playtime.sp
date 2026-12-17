// `play_time`: one point for every full minute a human is on RED or BLU and
// not idle (idlesystem, the same state as `playtime:afk` of titan-players).
// A second counts when it is seen, so map loads, a stalled server and time in
// spectator or idle add nothing; they pause the minute, they do not reset it.

#define PLAYTIME_POINT_SECONDS 60

void Playtime_Init()
{
	CreateTimer(1.0, Playtime_Tick, _, TIMER_REPEAT);
}

public Action Playtime_Tick(Handle timer)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client) || GetClientTeam(client) < view_as<int>(TFTeam_Red) || Law_IsIdle(client))
		{
			continue;
		}
		if (++g_iPlayedSeconds[client] >= PLAYTIME_POINT_SECONDS)
		{
			g_iPlayedSeconds[client] = 0;
			Law_Fire(client, 0, LAW_PLAY_TIME);
		}
	}
	return Plugin_Continue;
}
