// titan-seasonal: fireworks when RED wins an MvM mission (titantf/titan#1328),
// the New Year's fireworks (fireworks.sp, #1243) as a short, capped show
// around the RED team: Fireworks_StartNearRed.
//
// When a mission counts as won, once per win:
//   - stock MvM: mvm_mission_complete, which the game fires only when the
//     defenders (RED) beat the final wave; a failed wave (mvm_wave_failed) or
//     the robots' win never fires it;
//   - Machine Attacks (mvm_ma_ maps): the maps change level themselves and their
//     last wave never completes, so the map's own "continue" relay counts, the
//     one the titan-mvm-challenges configs name as each map's end
//     (game/custom/mvm/challenges: rl_continue, relay_continue, rl_finish,
//     mission_finish, relaywin). The last map of an episode that does fire
//     mvm_mission_complete shows them once, not twice.
// A new round (teamplay_round_start: a restarted mission, a failed wave) arms
// it again, and ends a victory show that is still running, its shells and
// particles removed. A map change ends everything (timers die with the map).
//
// `sm_fireworks_test` (admin flag n, cheats) plays the same capped show now,
// from the server console too. Every show logs "fireworks:" lines (fireworks.sp).

#define VICTORY_RADIUS 700.0   // launch spots this far from a RED player or spawn at most
#define VICTORY_HEIGHT 1000.0  // and burst this high over the ground at most

static const char g_sVictoryRelays[][] =
{
	"rl_continue",
	"relay_continue",
	"rl_finish",
	"mission_finish",
	"relaywin"
};

static bool s_bVictoryShown;   // fireworks for this mission win already (or skipped for safety)
static bool s_bVictoryMA;      // a Machine Attacks map: its relays end the mission

void Victory_Init()
{
	HookEvent("mvm_mission_complete", Event_VictoryMissionComplete, EventHookMode_PostNoCopy);
	HookEvent("mvm_wave_failed", Event_VictoryWaveFailed, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", Event_VictoryRoundStart, EventHookMode_PostNoCopy);
	HookEntityOutput("logic_relay", "OnTrigger", Output_VictoryRelay);
	RegAdminCmd("sm_fireworks_test", Command_FireworksTest, ADMFLAG_CHEATS, "Play the capped MvM victory fireworks around the RED team now");
	Victory_OnMapStart(); // late load
}

void Victory_OnMapStart()
{
	s_bVictoryShown = false;
	s_bVictoryMA = Seasonal_IsMachineAttacks();
}

public void Event_VictoryMissionComplete(Event event, const char[] name, bool dontBroadcast)
{
	Victory_Celebrate("mvm_mission_complete");
}

public void Event_VictoryWaveFailed(Event event, const char[] name, bool dontBroadcast)
{
	Fireworks_StopNearRed("stopped: wave failed");
}

public void Event_VictoryRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	s_bVictoryShown = false;
	Fireworks_StopNearRed("stopped: round restart");
}

/** Machine Attacks: the map's end-of-mission relay fired. */
public void Output_VictoryRelay(const char[] output, int caller, int activator, float delay)
{
	if (!s_bVictoryMA || s_bVictoryShown || caller <= MaxClients || !IsValidEntity(caller))
	{
		return;
	}
	char relay[64];
	GetEntPropString(caller, Prop_Data, "m_iName", relay, sizeof(relay));
	for (int i = 0; i < sizeof(g_sVictoryRelays); i++)
	{
		if (StrEqual(relay, g_sVictoryRelays[i], false))
		{
			char source[96];
			Format(source, sizeof(source), "Machine Attacks relay %s", relay);
			Victory_Celebrate(source);
			return;
		}
	}
}

/** Fireworks for this mission win, once; on MvM only (the robots never win a mission). */
static void Victory_Celebrate(const char[] source)
{
	if (s_bVictoryShown || GameRules_GetProp("m_bPlayingMannVsMachine") == 0)
	{
		return;
	}
	s_bVictoryShown = true;
	char why[128];
	Fireworks_StartNearRed("mission won", source, why, sizeof(why));
}

public Action Command_FireworksTest(int client, int args)
{
	char source[96], why[128];
	Format(source, sizeof(source), "sm_fireworks_test by %L", client);
	if (Fireworks_StartNearRed("test", source, why, sizeof(why)))
	{
		Seasonal_Reply(client, "Fireworks test: up to %d bursts in %d s around the RED team (\"fireworks:\" lines in the server log).", VICTORY_MAX_BURSTS, VICTORY_SECONDS);
	}
	else
	{
		Seasonal_Reply(client, "Fireworks test skipped for safety: %s.", why);
	}
	return Plugin_Handled;
}

/**
 * A spot near the RED team to launch from: the ground within VICTORY_RADIUS
 * of a living RED player (else a RED spawn point), in sight of them. Open sky
 * is preferred; indoors the shell bursts under the ceiling if there is room.
 */
bool Victory_LaunchSpot(float pos[3], float &burstZ)
{
	float anchors[MAXPLAYERS + 1][3];
	int count = 0;
	for (int client = 1; client <= MaxClients && count < sizeof(anchors); client++)
	{
		if (IsClientInGame(client) && IsPlayerAlive(client) && TF2_GetClientTeam(client) == TFTeam_Red)
		{
			GetClientAbsOrigin(client, anchors[count]);
			count++;
		}
	}
	if (count == 0)
	{
		// Nobody alive on RED (a test between rounds): RED's own spawn points.
		int spawn = -1;
		while (count < 16 && (spawn = FindEntityByClassname(spawn, "info_player_teamspawn")) != -1)
		{
			if (GetEntProp(spawn, Prop_Data, "m_iTeamNum") == view_as<int>(TFTeam_Red)
				&& !(HasEntProp(spawn, Prop_Data, "m_bDisabled") && GetEntProp(spawn, Prop_Data, "m_bDisabled")))
			{
				GetEntPropVector(spawn, Prop_Data, "m_vecAbsOrigin", anchors[count]);
				count++;
			}
		}
	}
	if (count == 0)
	{
		return false;
	}
	bool indoor = false;
	float indoorPos[3], indoorTop;
	for (int attempt = 0; attempt < 6; attempt++)
	{
		float ground[3], top;
		if (!Victory_GroundNear(anchors[GetRandomInt(0, count - 1)], ground))
		{
			continue;
		}
		float skyZ = ground[2];
		bool open = Sky_IsOpenAbove(ground, MASK_SOLID_BRUSHONLY, skyZ);
		top = skyZ - 64.0;
		if (top > ground[2] + VICTORY_HEIGHT)
		{
			top = ground[2] + VICTORY_HEIGHT;
		}
		if (top - ground[2] < 192.0)
		{
			continue; // a low roof
		}
		if (open)
		{
			pos = ground;
			burstZ = top;
			return true;
		}
		if (!indoor)
		{
			indoor = true;
			indoorPos = ground;
			indoorTop = top;
		}
	}
	if (indoor)
	{
		pos = indoorPos;
		burstZ = indoorTop;
	}
	return indoor;
}

/** The ground at a random spot up to VICTORY_RADIUS from `anchor`, with a clear line to it. */
static bool Victory_GroundNear(const float anchor[3], float ground[3])
{
	float eye[3], start[3], end[3];
	eye = anchor;
	eye[2] += 64.0;
	float angle = GetRandomFloat(0.0, 2.0 * FLOAT_PI);
	float distance = GetRandomFloat(150.0, VICTORY_RADIUS);
	start = eye;
	start[0] += Cosine(angle) * distance;
	start[1] += Sine(angle) * distance;
	TR_TraceRayFilter(eye, start, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Sky_TraceWorldOnly);
	if (TR_StartSolid() || TR_DidHit())
	{
		return false; // a wall between: not where the team can see it
	}
	end = start;
	end[2] -= 512.0;
	TR_TraceRayFilter(start, end, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Sky_TraceWorldOnly);
	if (TR_StartSolid() || !TR_DidHit())
	{
		return false; // over a pit
	}
	TR_GetEndPosition(ground);
	if (TR_GetPointContents(ground) & MASK_WATER)
	{
		return false;
	}
	ground[2] += 8.0;
	return true;
}
