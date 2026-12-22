// titan-legends: a robot server's legend stays where robots walk and players
// can hurt it (#1272). Live MvM showed a Legend on a ledge of the robots' spawn
// behind a fence: it could not walk off, and TF2 keeps the robots' spawn room
// shield (TFCond_UberchargedHidden) on a robot while it is in its spawn room,
// so no hit counted and the wave could not end.
// - Promoted (Spawn_Promote): where it stands goes through the shared spot
//   finder's robot path check (include/titan/spots/path.inc). In its spawn
//   room or on the path it stays; anywhere else (a roof, a ledge, off the nav)
//   it moves to the nearest robot path spot.
// - Each power tick: a legend that has not moved UNSTICK_STILL_UNITS for
//   UNSTICK_STILL_TICKS seconds while off the path, still shielded, with no
//   human in sight, or that its own bot logic reports stuck, or that is still
//   in a spawn room (func_respawnroom or a spawn room nav area) after
//   UNSTICK_ROOM_TICKS seconds, or that has seen no human for
//   UNSTICK_HUNT_TICKS seconds even while it walks, moves near the defenders:
//   a robot path spot UNSTICK_HUNT_GAP to UNSTICK_HUNT_RADIUS from the nearest
//   living human out of a spawn room (none: a stuck one goes to the nearest
//   robot path spot, then the spot it spawned at, never another spawn point;
//   one that only saw no human walks on). One log line each:
//   "Legends: moved Legend <n> <name> (slot <s>) from <x y z> to <x y z> (<where>): <reason> (#1272, #1292)".
// - Out of every spawn room, or once moved, the spawn shield and any no-damage
//   state are taken off: a legend in play can always be hurt, after
//   UNSTICK_GUARD seconds of visible ÜberCharge. The first time out:
//   "Legends: Legend <n> <name> (slot <s>) left its spawn after <t>s at <x y z> (#1292)".
// #1292: the watchdog of #1272 did not help a legend that paced in a spawn
// with no func_respawnroom (the still count restarted, the room count never
// began), exempted Engineers and Medics, put it back on the path spot nearest
// to itself (the spawn exit, so its bot walked back in) or on any robot spawn
// point (MvM has hidden ones: "nowhere to be found"). mvm-boss.sp resets its
// bot so it hunts at all.
// On a normal server the neutral legend has its own camp rule (neutral-fight.sp).

#define UNSTICK_STILL_UNITS 32.0
#define UNSTICK_STILL_TICKS 8   // power ticks (seconds) standing still before it counts as stuck
#define UNSTICK_ROOM_TICKS  12  // seconds in a spawn room before it is moved out
#define UNSTICK_HUNT_TICKS  25  // seconds with no human in sight before it is moved near one
#define UNSTICK_HUNT_RADIUS 1500.0
#define UNSTICK_HUNT_GAP    384.0 // not closer than this to the human
#define UNSTICK_GUARD       2.0   // seconds of visible ÜberCharge when it comes out or is moved
#define UNSTICK_BOT_SECONDS 5.0 // the bot's own stuck time that counts on its own
#define UNSTICK_SEE_RANGE   2500.0
#define UNSTICK_NEAR_UNITS  64.0 // a spot this close is where it stands already

static float s_fUnPos[MAX_LEGENDS_ACTIVE][3];
static int s_iUnStill[MAX_LEGENDS_ACTIVE];
static int s_iUnRoom[MAX_LEGENDS_ACTIVE];
static int s_iUnUnseen[MAX_LEGENDS_ACTIVE];
static int s_iUnShield[MAX_LEGENDS_ACTIVE];
static float s_fUnSpawn[MAX_LEGENDS_ACTIVE][3];
static bool s_bUnSpawn[MAX_LEGENDS_ACTIVE];
static int s_iUnOut[MAX_LEGENDS_ACTIVE]; // seconds before it first left a spawn room, -1 once out

void Unstick_OnMapStart()
{
	// The nav mesh and the map's entities are in by then (#1265 proof line).
	CreateTimer(10.0, Timer_SpotsSelfCheck, _, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_SpotsSelfCheck(Handle timer)
{
	TitanSpots_SelfCheck();
	return Plugin_Stop;
}

static bool Unstick_Applies(int slot)
{
	return slot != -1 && g_bRobotServer && !g_bBossNeutral[slot];
}

/** Spawn_Promote: check where the new legend stands, move it to the robot path when robots cannot walk from there. */
void Unstick_Promoted(int client, int slot)
{
	if (!Unstick_Applies(slot))
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	s_fUnPos[slot] = pos;
	s_iUnStill[slot] = 0;
	s_iUnRoom[slot] = 0;
	s_iUnUnseen[slot] = 0;
	s_iUnShield[slot] = 0;
	s_bUnSpawn[slot] = false;
	TitanSpots_ReadMap();
	char verdict[16];
	TitanSpots_PathAt(pos, verdict, sizeof(verdict));
	bool inRoom = StrEqual(verdict, "room") || TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 0.0);
	s_iUnOut[slot] = inRoom ? 0 : -1; // counts its seconds in the spawn room until it leaves (#1292)
	if (inRoom)
	{
		s_fUnSpawn[slot] = pos; // its robot spawn, to go back to when no path spot is found
		s_bUnSpawn[slot] = true;
	}
	LogMessage("Legends: Legend %s %s (slot %d) spawn at %.0f %.0f %.0f: walkable check %s (#1272)",
		g_Boss[slot].numeral, g_Boss[slot].name, slot, pos[0], pos[1], pos[2], inRoom ? "room" : verdict);
	if (!inRoom && (StrEqual(verdict, "off") || StrEqual(verdict, "offpath")))
	{
		char reason[48];
		FormatEx(reason, sizeof(reason), "spawn point %s", verdict);
		Unstick_Move(client, slot, pos, reason);
	}
}

/** Each power tick (powers.sp): the still, room and shield counts, and a move when the legend is stuck. */
void Unstick_Tick(int client)
{
	int slot = Legends_SlotOf(client);
	if (MvmBoss_Tick(client, slot) || !Unstick_Applies(slot))
	{
		return; // left with its wave (#1294), or not a robot server's legend
	}
	if (g_iBossTicks[slot] % 10 == 1)
	{
		TitanSpots_ReadMap(); // the spawn rooms and hurt triggers (doors may come and go)
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	if (GetVectorDistance(pos, s_fUnPos[slot]) > UNSTICK_STILL_UNITS)
	{
		s_fUnPos[slot] = pos;
		s_iUnStill[slot] = 0;
	}
	else
	{
		s_iUnStill[slot]++;
	}
	bool inRoom = Unstick_InRoom(pos);
	s_iUnRoom[slot] = inRoom ? s_iUnRoom[slot] + 1 : 0;
	s_iUnUnseen[slot] = Unstick_SeesHuman(client) ? 0 : s_iUnUnseen[slot] + 1;
	if (!inRoom && s_iUnOut[slot] >= 0)
	{
		LogMessage("Legends: Legend %s %s (slot %d) left its spawn after %ds at %.0f %.0f %.0f (#1292)",
			g_Boss[slot].numeral, g_Boss[slot].name, slot, s_iUnOut[slot], pos[0], pos[1], pos[2]);
		s_iUnOut[slot] = -1;
		Unstick_Unshield(client);
		Unstick_Guard(client);
	}
	else if (inRoom && s_iUnOut[slot] >= 0)
	{
		s_iUnOut[slot]++;
	}
	bool shielded = Unstick_Shielded(client);
	if (!inRoom && shielded)
	{
		// Out of its spawn room the shield must go (TF2 takes it off within a second on its own).
		if (++s_iUnShield[slot] >= 2)
		{
			Unstick_Unshield(client);
			LogMessage("Legends: Legend %s %s (slot %d) lost its spawn shield at %.0f %.0f %.0f out of spawn (#1272)",
				g_Boss[slot].numeral, g_Boss[slot].name, slot, pos[0], pos[1], pos[2]);
			s_iUnShield[slot] = 0;
		}
	}
	else
	{
		s_iUnShield[slot] = 0;
	}

	char reason[64];
	bool stuck = Unstick_Reason(client, slot, pos, inRoom, shielded, reason, sizeof(reason));
	if (!stuck && !Unstick_Hunts(slot, reason, sizeof(reason)))
	{
		return;
	}
	s_iUnStill[slot] = 0;
	s_iUnRoom[slot] = 0;
	s_iUnUnseen[slot] = 0;
	Unstick_Move(client, slot, pos, reason, !stuck);
}

/** Why the legend counts as stuck now, false when it does not. */
static bool Unstick_Reason(int client, int slot, const float pos[3], bool inRoom, bool shielded, char[] reason, int maxlen)
{
	if (s_iUnRoom[slot] >= UNSTICK_ROOM_TICKS)
	{
		FormatEx(reason, maxlen, "in a spawn room %ds", s_iUnRoom[slot]);
		return true;
	}
	float botStuck = 0.0;
	bool bot = s_iUnStill[slot] >= UNSTICK_STILL_TICKS / 2 && TitanSpots_BotStuck(client, botStuck) && botStuck >= UNSTICK_BOT_SECONDS;
	if (s_iUnStill[slot] < UNSTICK_STILL_TICKS)
	{
		if (bot)
		{
			FormatEx(reason, maxlen, "no path (bot stuck %.0fs)", botStuck);
		}
		return bot;
	}
	char verdict[16];
	TitanSpots_PathAt(pos, verdict, sizeof(verdict));
	if (StrEqual(verdict, "nonav"))
	{
		return false; // no nav mesh: nowhere to move it to, the shield rule above still holds
	}
	if (!inRoom && !StrEqual(verdict, "ok") && !StrEqual(verdict, "room"))
	{
		FormatEx(reason, maxlen, "still %ds, %s", s_iUnStill[slot], verdict);
		return true;
	}
	if (shielded || inRoom)
	{
		FormatEx(reason, maxlen, "still %ds, %s", s_iUnStill[slot], inRoom ? "in a spawn room" : "shielded");
		return true;
	}
	if (bot)
	{
		FormatEx(reason, maxlen, "still %ds, no path (bot stuck %.0fs)", s_iUnStill[slot], botStuck);
		return true;
	}
	// A Heavy that stands and fires is not stuck. A legend of any class hunts: no Engineer nest or Medic patient keeps it (#1292).
	if (s_iUnUnseen[slot] >= UNSTICK_STILL_TICKS)
	{
		FormatEx(reason, maxlen, "still %ds, no human in sight", s_iUnStill[slot]);
		return true;
	}
	return false;
}

/** Walking or not, it has seen no defender for UNSTICK_HUNT_TICKS seconds while one is alive (#1292). */
static bool Unstick_Hunts(int slot, char[] reason, int maxlen)
{
	if (s_iUnUnseen[slot] < UNSTICK_HUNT_TICKS)
	{
		return false;
	}
	FormatEx(reason, maxlen, "no human in sight %ds", s_iUnUnseen[slot]);
	return true;
}

/** In a spawn room: a func_respawnroom, or a nav area TF2 marks as a spawn room (an MvM robot spawn often has no trigger, #1292). */
static bool Unstick_InRoom(const float pos[3])
{
	if (TitanSpots_InTrigger(pos, TITAN_SPOTS_ROOMS, 0.0))
	{
		return true;
	}
	char verdict[16];
	TitanSpots_PathAt(pos, verdict, sizeof(verdict));
	return StrEqual(verdict, "room");
}

/** A short visible ÜberCharge: the only protection a legend in play has. */
static void Unstick_Guard(int client)
{
	TF2_AddCondition(client, TFCond_UberchargedCanteen, UNSTICK_GUARD);
}

/** The robots' spawn room shield or another no-damage state (not a Medic's or a canteen's ÜberCharge, those end on their own). */
static bool Unstick_Shielded(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_UberchargedHidden) || GetEntProp(client, Prop_Data, "m_takedamage") != 2;
}

/** Hits count again: the spawn shield goes and the robot takes damage (DAMAGE_YES). */
static void Unstick_Unshield(int client)
{
	TF2_RemoveCondition(client, TFCond_UberchargedHidden);
	if (GetEntProp(client, Prop_Data, "m_takedamage") != 2)
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 2, 1);
	}
}

/** A human of another side the legend can see within UNSTICK_SEE_RANGE (it is fighting, not stuck). */
static bool Unstick_SeesHuman(int client)
{
	float eye[3], other[3];
	GetClientEyePosition(client, eye);
	int team = GetClientTeam(client);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || IsFakeClient(i) || !IsPlayerAlive(i) || GetClientTeam(i) == team || GetClientTeam(i) < 2)
		{
			continue;
		}
		GetClientEyePosition(i, other);
		if (GetVectorDistance(eye, other) > UNSTICK_SEE_RANGE)
		{
			continue;
		}
		TR_TraceRayFilter(eye, other, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Spawn_TraceWorld, client);
		if (!TR_DidHit())
		{
			return true;
		}
	}
	return false;
}

/**
 * The legend goes near the defenders: a robot path spot its hull fits near the
 * nearest living human out of a spawn room, else the robot path spot nearest
 * to itself (never within UNSTICK_NEAR_UNITS of where it stands, in a spawn
 * room or a hurt trigger), else the spot it spawned at when it is out of
 * there; then its shield goes. One log line. A legend that only `hunts` (not
 * stuck) goes near a defender or stays.
 */
static void Unstick_Move(int client, int slot, const float from[3], const char[] reason, bool hunts = false)
{
	float to[3];
	char where[48] = "robot path";
	int human = Unstick_NearestHuman(client, from);
	if (human != 0 && Unstick_NearHuman(client, human, to))
	{
		FormatEx(where, sizeof(where), "near %N", human);
	}
	else if (hunts)
	{
		return; // no defender out of a spawn room, or no path spot near one: it walks on
	}
	else if (!Unstick_FindPathSpot(client, from, to))
	{
		if (!Unstick_RobotSpawn(slot, from, to))
		{
			LogMessage("Legends: Legend %s %s (slot %d) stuck at %.0f %.0f %.0f: %s, no spot near a defender, robot path spot or own spawn to move it to (#1272, #1292)",
				g_Boss[slot].numeral, g_Boss[slot].name, slot, from[0], from[1], from[2], reason);
			Unstick_Unshield(client);
			return;
		}
		strcopy(where, sizeof(where), "own spawn");
	}
	TeleportEntity(client, to, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	s_fUnPos[slot] = to;
	s_iUnUnseen[slot] = 0;
	if (!Unstick_InRoom(to))
	{
		Unstick_Unshield(client);
		Unstick_Guard(client);
	}
	Titan_CreateParticleAt("teleported_mvm_bot", to, 2.0);
	LogMessage("Legends: moved Legend %s %s (slot %d) from %.0f %.0f %.0f to %.0f %.0f %.0f (%s): %s (#1272, #1292)",
		g_Boss[slot].numeral, g_Boss[slot].name, slot, from[0], from[1], from[2], to[0], to[1], to[2], where, reason);
}

/** The living human of another side nearest to `pos` and out of every spawn room, 0 none. */
static int Unstick_NearestHuman(int client, const float pos[3])
{
	int team = GetClientTeam(client), best = 0;
	float bestDist = -1.0, at[3];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || IsFakeClient(i) || !IsPlayerAlive(i) || GetClientTeam(i) == team || GetClientTeam(i) < 2)
		{
			continue;
		}
		GetClientAbsOrigin(i, at);
		float dist = GetVectorDistance(at, pos);
		if ((bestDist < 0.0 || dist < bestDist) && !TitanSpots_InTrigger(at, TITAN_SPOTS_ROOMS, 0.0))
		{
			bestDist = dist;
			best = i;
		}
	}
	return best;
}

/** A robot path spot UNSTICK_HUNT_GAP to UNSTICK_HUNT_RADIUS from `human`, nearest first, where the legend's hull fits. */
static bool Unstick_NearHuman(int client, int human, float to[3])
{
	float at[3], spots[TITAN_SPOTS_PATH_MAX][3], ground[3];
	char why[64];
	GetClientAbsOrigin(human, at);
	int n = TitanSpots_PathNear(at, UNSTICK_HUNT_RADIUS, spots, TITAN_SPOTS_PATH_MAX);
	for (int i = 0; i < n; i++)
	{
		if (GetVectorDistance(spots[i], at) < UNSTICK_HUNT_GAP || !TitanSpots_Ground(spots[i], ground))
		{
			continue;
		}
		if (Unstick_HullFits(client, ground) && TitanSpots_PointOk(ground, "legend-unstick", why, sizeof(why), false))
		{
			to = ground;
			to[2] += 8.0;
			return true;
		}
	}
	return false;
}

/** The nearest path area centre (within 1024, then 4096, then 16384 units) where the legend's hull fits. */
static bool Unstick_FindPathSpot(int client, const float from[3], float to[3])
{
	static const float radii[] = { 1024.0, 4096.0, 16384.0 };
	float spots[TITAN_SPOTS_PATH_MAX][3], ground[3];
	char why[64];
	for (int r = 0; r < sizeof(radii); r++)
	{
		int n = TitanSpots_PathNear(from, radii[r], spots, TITAN_SPOTS_PATH_MAX);
		for (int i = 0; i < n; i++)
		{
			if (GetVectorDistance(spots[i], from) < UNSTICK_NEAR_UNITS || !TitanSpots_Ground(spots[i], ground))
			{
				continue;
			}
			if (Unstick_HullFits(client, ground) && TitanSpots_PointOk(ground, "legend-unstick", why, sizeof(why), false))
			{
				to = ground;
				to[2] += 8.0;
				return true;
			}
		}
		if (n == TITAN_SPOTS_PATH_MAX)
		{
			return false; // there were path areas near; none fit (a wider search finds the same ones first)
		}
	}
	return false;
}

/** The legend's own hull (its size now) fits a step above `ground`, players aside. */
static bool Unstick_HullFits(int client, const float ground[3])
{
	float start[3], mins[3], maxs[3];
	GetClientMins(client, mins);
	GetClientMaxs(client, maxs);
	start = ground;
	start[2] += 8.0;
	TR_TraceHullFilter(start, start, mins, maxs, MASK_PLAYERSOLID, Spawn_TraceWorld, client);
	return !TR_DidHit();
}

/**
 * Where the legend spawned (when that was its spawn room) and it is out of a
 * spawn room now. No other spawn point: MvM has hidden ones out of play (#1292).
 */
static bool Unstick_RobotSpawn(int slot, const float from[3], float to[3])
{
	if (!s_bUnSpawn[slot] || GetVectorDistance(s_fUnSpawn[slot], from) < UNSTICK_NEAR_UNITS || Unstick_InRoom(from))
	{
		return false;
	}
	to = s_fUnSpawn[slot];
	return true;
}
