// `distance` and `distance_air`, as the legacy plugin counted them: every half
// second a living human on RED or BLU who moved at least DISTANCE_STEP hammer
// units gets +1, `distance` on the ground and `distance_air` in the air
// (noclip never counts). Sent per step, so the challenge filters (class, Dead
// Ringer, stun) see the moment the player moved.

#define DISTANCE_STEP 20.0

float g_vDistanceLast[MAXPLAYERS + 1][3];
bool g_bDistanceTracked[MAXPLAYERS + 1];

void Distance_Init()
{
	CreateTimer(0.5, Distance_Tick, _, TIMER_REPEAT);
}

public Action Distance_Tick(Handle timer)
{
	float pos[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client) || !IsPlayerAlive(client) || GetClientTeam(client) < view_as<int>(TFTeam_Red))
		{
			g_bDistanceTracked[client] = false;
			continue;
		}
		GetClientAbsOrigin(client, pos);
		if (g_bDistanceTracked[client] && GetEntityMoveType(client) != MOVETYPE_NOCLIP
			&& GetVectorDistance(g_vDistanceLast[client], pos) >= DISTANCE_STEP)
		{
			if (GetEntityFlags(client) & FL_ONGROUND)
			{
				Law_Fire(client, 0, LAW_DISTANCE);
			}
			else
			{
				Law_Fire(client, 0, LAW_DISTANCE_AIR);
			}
		}
		g_vDistanceLast[client] = pos;
		g_bDistanceTracked[client] = true;
	}
	return Plugin_Continue;
}
