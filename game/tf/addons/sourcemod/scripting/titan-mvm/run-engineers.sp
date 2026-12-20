// titan-mvm: the Civilian run (#1096, ported from Renown's sidequest engineers.inc, civilian.inc
// and hud.inc). Three friendly Engineers, stock TF2 class bots like the side quest NPCs of #865,
// stand at random nav mesh spots (include/titan/spots.inc): out of the spawn rooms, clear of the
// objectives, at least RUN_ENGINEER_FROM_ROBOTS from every robot and the robots' spawn, and out of
// sight of every living robot when the wave starts. Where the map has room they stand apart and
// near the robots' route, so the robots come by them.
//
// They start with RUN_START_UBER seconds of Uber, and one hit takes at most titan_mvm_run_hit_cap
// (a share) of their health, so x1000 robots cannot one-shot them. Their health follows the
// defenders and x1000 (Run_EngineerHealth); the robots' own pressure follows scale.sp. A marker
// over each shows its health and distance to every defender, the run HUD line all three. The
// run is lost the moment one is down and won when titan_mvm_civilian_seconds run out with all
// three standing. A map without room for them does not offer the run (run-menu.sp says why).

#define ENGINEERS_BATCHES 8           // nav candidate batches one search reads at most
#define ENGINEERS_CANDIDATES 256      // ENGINEERS_BATCHES times TITAN_SPOTS_NAV_BATCH
#define ENGINEERS_OBJECTIVE_CLEAR 512.0
#define ENGINEERS_PLAYER_CLEAR 96.0   // not on top of a defender when the wave starts
#define ENGINEERS_EYE 64.0            // a robot sees a spot when it sees this high above it
#define ENGINEERS_MARK_EVERY 40       // run ticks (10 s) between marker refreshes without a hit

static const char g_sEngineerNames[RUN_ENGINEERS][] = { "Engineer A", "Engineer B", "Engineer C" };
static int g_iEngineers[RUN_ENGINEERS];     // userids, 0 when there is none
static int g_iEngineersShown[RUN_ENGINEERS]; // health on the marker
static int g_iEngineersHealth;
static int g_iEngineersSteps;
static int g_iEngineersTicks;
static int g_iEngineersRoom = -1;           // this map: 1 room for 3 Engineers, 0 none, -1 not looked
// Engineers_Find's candidates, kept off the plugin stack.
static float g_fEngineersSpot[ENGINEERS_CANDIDATES][3];
static float g_fEngineersFromRobots[ENGINEERS_CANDIDATES];
static float g_fEngineersFromRoute[ENGINEERS_CANDIDATES];
static bool g_bEngineersSeen[ENGINEERS_CANDIDATES];

void Engineers_OnMapStart()
{
	TitanSpots_OnMapStart();
	g_iEngineersRoom = -1;
	for (int slot = 0; slot < RUN_ENGINEERS; slot++)
	{
		g_iEngineers[slot] = 0;
	}
}

void Engineers_Cleanup()
{
	TitanSpots_Cleanup();
}

static int Engineers_Client(int slot)
{
	return g_iEngineers[slot] == 0 ? 0 : GetClientOfUserId(g_iEngineers[slot]);
}

/** The slot of a Civilian Engineer, -1 for anyone else. */
static int Engineers_SlotOf(int client)
{
	for (int slot = 0; client > 0 && slot < RUN_ENGINEERS; slot++)
	{
		if (Engineers_Client(slot) == client)
		{
			return slot;
		}
	}
	return -1;
}

/** run-menu.sp: whether this map has room for the Engineers; `why` says why not. Looked up once a map. */
bool Engineers_Room(char[] why, int maxlen)
{
	if (g_iEngineersRoom == -1)
	{
		float spots[RUN_ENGINEERS][3];
		if (Engineers_Find(spots, false) == RUN_ENGINEERS)
		{
			g_iEngineersRoom = 1;
		}
		else if (g_iTitanSpotsNavAreas >= 0)
		{
			g_iEngineersRoom = 0;
			LogMessage("titan-mvm: no room for %d Engineers on this map: the Civilian run is not offered", RUN_ENGINEERS);
		}
	}
	if (g_iEngineersRoom == 1)
	{
		return true;
	}
	strcopy(why, maxlen, g_iEngineersRoom == 0 ? "no room for 3 Engineers away from the robots on this map" : "no nav mesh on this map");
	return false;
}

/**
 * Up to RUN_ENGINEERS spots in `spots`; returns how many. `live`: the wave starts, so living
 * robots count (distance and sight) and the defenders keep a little room.
 */
static int Engineers_Find(float spots[RUN_ENGINEERS][3], bool live)
{
	TitanSpots_ReadMap();
	Route_Plan();
	TitanSpotOptions opt;
	opt.Init();
	opt.objectiveClear = ENGINEERS_OBJECTIVE_CLEAR;
	opt.playerClear = live ? ENGINEERS_PLAYER_CLEAR : 0.0;
	opt.side = TitanSpotSide_Any;
	float batch[TITAN_SPOTS_NAV_BATCH][3], spot[3];
	int count = 0;
	for (int b = 0; b < ENGINEERS_BATCHES && count < ENGINEERS_CANDIDATES; b++)
	{
		int n = TitanSpots_NavCandidates(batch, TITAN_SPOTS_NAV_BATCH);
		if (n == 0)
		{
			break;
		}
		for (int i = 0; i < n && count < ENGINEERS_CANDIDATES; i++)
		{
			if (!TitanSpots_Check(batch[i], opt, batch, 0, spot))
			{
				continue;
			}
			bool seen = false;
			g_fEngineersSpot[count] = spot;
			g_fEngineersFromRobots[count] = Engineers_FromRobots(spot, live, seen);
			g_bEngineersSeen[count] = seen;
			g_fEngineersFromRoute[count] = Route_Nearest(spot);
			count++;
		}
	}
	int best = 0;
	for (int pass = 0; pass < 2 && best < RUN_ENGINEERS; pass++)
	{
		best = Engineers_Pick(spots, count, pass == 0);
	}
	return best;
}

/** One pass over the candidates: the first that fit, each apart from the ones before. */
static int Engineers_Pick(float spots[RUN_ENGINEERS][3], int count, bool strict)
{
	int found = 0;
	for (int i = 0; i < count && found < RUN_ENGINEERS; i++)
	{
		float apart = 1.0e9;
		for (int k = 0; k < found; k++)
		{
			float distance = GetVectorDistance(g_fEngineersSpot[i], spots[k]);
			apart = distance < apart ? distance : apart;
		}
		if (Run_EngineerSpotFits(g_fEngineersFromRobots[i], apart, g_fEngineersFromRoute[i], g_bEngineersSeen[i], strict))
		{
			spots[found++] = g_fEngineersSpot[i];
		}
	}
	return found;
}

/** How close the robots' spawn (and, `live`, the nearest living robot) is; `seen` when a living robot sees the spot. */
static float Engineers_FromRobots(const float spot[3], bool live, bool &seen)
{
	seen = false;
	float nearest = Route_RobotDistance(spot);
	if (!live)
	{
		return nearest;
	}
	float target[3], at[3], eye[3];
	target = spot;
	target[2] += ENGINEERS_EYE;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || !IsPlayerAlive(client) || GetClientTeam(client) != view_as<int>(TFTeam_Blue))
		{
			continue;
		}
		GetClientAbsOrigin(client, at);
		float distance = GetVectorDistance(spot, at);
		nearest = distance < nearest ? distance : nearest;
		if (!seen)
		{
			GetClientEyePosition(client, eye);
			TR_TraceRayFilter(eye, target, MASK_VISIBLE, RayType_EndPoint, TitanSpots_TraceWorld);
			seen = !TR_DidHit();
		}
	}
	return nearest;
}

/** The wave started: the Engineers stand at their spots. */
bool Engineers_Start()
{
	Engineers_Stop();
	float spots[RUN_ENGINEERS][3];
	int found = Engineers_Find(spots, true);
	if (found < RUN_ENGINEERS)
	{
		LogMessage("titan-mvm: only %d of %d spots for the Civilian Engineers", found, RUN_ENGINEERS);
		return false;
	}
	g_iEngineersHealth = Run_EngineerHealth(Scale_Defenders(), Scale_X1000Damage());
	for (int slot = 0; slot < RUN_ENGINEERS; slot++)
	{
		if (!Engineers_Spawn(slot, spots[slot]))
		{
			LogError("titan-mvm: %s could not join RED", g_sEngineerNames[slot]);
			Engineers_Stop();
			return false;
		}
	}
	g_iEngineersSteps = 0;
	g_iEngineersTicks = 0;
	Engineers_Mark(true);
	LogMessage("titan-mvm: %d Engineers stand with %d HP and %.0f s of Uber", RUN_ENGINEERS, g_iEngineersHealth, RUN_START_UBER);
	return true;
}

static bool Engineers_Spawn(int slot, const float pos[3])
{
	int bot = CreateFakeClient(g_sEngineerNames[slot]);
	if (bot <= 0 || bot > MaxClients)
	{
		return false;
	}
	g_iEngineers[slot] = GetClientUserId(bot);
	ChangeClientTeam(bot, view_as<int>(TFTeam_Red));
	TF2_SetPlayerClass(bot, TFClass_Engineer, false, true);
	TF2_RespawnPlayer(bot);
	if (!IsPlayerAlive(bot))
	{
		return false;
	}
	float angles[3], zero[3];
	angles[1] = GetRandomFloat(-180.0, 180.0);
	TeleportEntity(bot, pos, angles, zero);
	// No knockback and no airblast: the robots cannot push an Engineer off its spot or a ledge.
	char code[256];
	FormatEx(code, sizeof(code), "self.AddCustomAttribute(\"max health additive bonus\", %d, -1); self.AddCustomAttribute(\"damage force reduction\", 0, -1); self.AddCustomAttribute(\"airblast vulnerability multiplier\", 0, -1)", g_iEngineersHealth - RUN_CLASS_HEALTH);
	SetVariantString(code);
	AcceptEntityInput(bot, "RunScriptCode");
	SetEntProp(bot, Prop_Data, "m_iMaxHealth", g_iEngineersHealth);
	SetEntityHealth(bot, g_iEngineersHealth);
	if (HasEntProp(bot, Prop_Send, "m_bGlowEnabled"))
	{
		SetEntProp(bot, Prop_Send, "m_bGlowEnabled", 1);
	}
	TF2_AddCondition(bot, TFCond_UberchargedCanteen, RUN_START_UBER);
	SDKHook(bot, SDKHook_OnTakeDamageAlive, Engineers_OnTakeDamage);
	return true;
}

public Action Engineers_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	float capped = Run_CapHit(damage, g_iEngineersHealth, g_cvRunHitCap.FloatValue);
	if (capped == damage)
	{
		return Plugin_Continue;
	}
	damage = capped;
	return Plugin_Changed;
}

/** Every run tick: lost when one is down, won when the clock ran out, step XP each quarter. */
void Engineers_Tick(float elapsed, float seconds)
{
	int standing = 0, down = -1;
	for (int slot = 0; slot < RUN_ENGINEERS; slot++)
	{
		int bot = Engineers_Client(slot);
		if (bot != 0 && IsPlayerAlive(bot))
		{
			standing++;
		}
		else if (down == -1)
		{
			down = slot;
		}
	}
	int outcome = Run_CivilianOutcome(standing, RUN_ENGINEERS, elapsed >= seconds);
	if (outcome < 0)
	{
		Engineers_Down(down);
		return;
	}
	if (outcome > 0)
	{
		Run_End(true, "every Engineer made it");
		return;
	}
	int steps = Run_CivilianSteps(elapsed, seconds);
	if (steps > g_iEngineersSteps)
	{
		g_iEngineersSteps = steps;
		char held[16], text[96];
		Run_FormatClock(RoundToFloor(seconds * float(steps) / float(RUN_CIVILIAN_STEPS)), held, sizeof(held));
		FormatEx(text, sizeof(text), "%s held: all %d Engineers are still up.", held, RUN_ENGINEERS);
		Run_Step(text);
	}
	Engineers_Mark(++g_iEngineersTicks % ENGINEERS_MARK_EVERY == 0);
}

static void Engineers_Down(int slot)
{
	char why[64];
	FormatEx(why, sizeof(why), "%s is down", g_sEngineerNames[slot]);
	Run_End(false, why);
}

/** run.sp player_death during a live Civilian run: the run is lost the moment an Engineer dies. */
void Engineers_OnDeath(int client)
{
	int slot = Engineers_SlotOf(client);
	if (slot != -1)
	{
		Engineers_Down(slot);
	}
}

/** A marker over each Engineer with its health, refreshed when it changed (or `all`). */
static void Engineers_Mark(bool all)
{
	float pos[3];
	char text[48];
	for (int slot = 0; slot < RUN_ENGINEERS; slot++)
	{
		int bot = Engineers_Client(slot);
		if (bot == 0 || !IsPlayerAlive(bot))
		{
			continue;
		}
		int health = GetClientHealth(bot);
		if (!all && health == g_iEngineersShown[slot])
		{
			continue;
		}
		g_iEngineersShown[slot] = health;
		GetClientAbsOrigin(bot, pos);
		FormatEx(text, sizeof(text), "%s  %d HP", g_sEngineerNames[slot], health);
		Route_Annotate(slot, pos, bot, text, 9999.0);
	}
}

/** The run HUD line: "Engineer A 450/500 · Engineer B 500/500 · Engineer C down". */
void Engineers_State(char[] state, int maxlen)
{
	state[0] = '\0';
	char part[48];
	for (int slot = 0; slot < RUN_ENGINEERS; slot++)
	{
		int bot = Engineers_Client(slot);
		if (bot != 0 && IsPlayerAlive(bot))
		{
			FormatEx(part, sizeof(part), "%s%s %d/%d", slot > 0 ? " · " : "", g_sEngineerNames[slot], GetClientHealth(bot), g_iEngineersHealth);
		}
		else
		{
			FormatEx(part, sizeof(part), "%s%s down", slot > 0 ? " · " : "", g_sEngineerNames[slot]);
		}
		StrCat(state, maxlen, part);
	}
}

/** The Engineers go (end of the run, map change, plugin end). */
void Engineers_Stop()
{
	for (int slot = 0; slot < RUN_ENGINEERS; slot++)
	{
		int bot = Engineers_Client(slot);
		g_iEngineers[slot] = 0;
		g_iEngineersShown[slot] = 0;
		if (bot != 0 && IsClientInGame(bot))
		{
			KickClient(bot, "The Civilian run is over");
		}
	}
}

/** An Engineer left without the plugin kicking it: the run is lost. */
void Engineers_OnDisconnect(int client)
{
	int slot = Engineers_SlotOf(client);
	if (slot == -1)
	{
		return;
	}
	g_iEngineers[slot] = 0;
	if (g_RunPhase == RunPhase_Live)
	{
		char why[64];
		FormatEx(why, sizeof(why), "%s left", g_sEngineerNames[slot]);
		Run_End(false, why);
	}
}
