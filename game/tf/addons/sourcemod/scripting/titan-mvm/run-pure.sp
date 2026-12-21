// titan-mvm: the pure rules of the Escort, Raid and Demolition runs (#1095, from Renown's
// mission_end.inc, escort_vip.inc, escort_courier.inc and raid_capture.inc) and the Civilian run
// (#1096, Renown's sidequest engineers.inc and civilian.inc); Defend the Fort's own rules are in
// run-fort-pure.sp (#1142). No game state here:
// tests/test-titan-mvm-runs.sp includes this file on its own.
//
// A run is one mission: armed from !mission, live from the first wave start, over at its win or
// loss. An Over run never goes live again (no restart, no wave 1 of the same run); only the next
// mission or a cancel brings the plugin back to Idle.

#define RUN_NONE 0
#define RUN_ESCORT 1
#define RUN_RAID 2
#define RUN_DEMOLITION 3
#define RUN_CIVILIAN 4
#define RUN_FORT 5
#define RUN_KINDS 6

// The Civilian (Renown escort.inc, #285, #87).
#define RUN_HEALTH_BASE 600
#define RUN_HEALTH_PER_DEFENDER 200
#define RUN_HEALTH_MAX 2000
#define RUN_CLASS_HEALTH 125
#define RUN_CIVILIAN_SCALE 1.25
#define RUN_START_UBER 8.0          // seconds of Uber at the start
#define RUN_HEAD_START 8.0          // seconds the Civilian stands still first
#define RUN_SAFE_DISTANCE 900.0     // no robot spawn this close to the route (#285)
#define RUN_FOLLOW_RADIUS 500.0     // it walks only with a living defender this close
#define RUN_LEGS 3

// The route: from outside the RED spawn toward the robots' spawn.
#define RUN_ROUTE_MIN 1500.0
#define RUN_POINT_SPACING 800.0
#define RUN_POINTS_MIN 3
#define RUN_POINTS_MAX 5

// Raid capture (Renown raid_capture.inc): 40 s for one defender, faster with more by TF2's own
// rule (1 + 1/2 + 1/3 + 1/4), a full bar drains in 20 s when nobody is on it.
#define RUN_CAPTURE_RADIUS 160.0
#define RUN_CAPTURE_SECONDS 40.0
#define RUN_DECAY_SECONDS 20.0
#define RUN_RATE_PLAYERS 4

// Demolition: robot sentries on the robots' side, all live at once.
#define RUN_TARGETS 3
#define RUN_TARGET_HEALTH 2000
#define RUN_TARGET_FROM 0.4         // the first target sits past this share of the route

// Civilian (#1096, Renown sidequest engineers.inc and civilian.inc): keep 3 friendly Engineers
// alive until the clock runs out. 500 HP and 100 more a defender past the first, at most 1200.
#define RUN_ENGINEERS 3
#define RUN_ENGINEER_HEALTH 500
#define RUN_ENGINEER_PER_DEFENDER 100
#define RUN_ENGINEER_HEALTH_MAX 1200
#define RUN_ENGINEER_FROM_ROBOTS 1000.0 // no Engineer this close to a robot or the robots' spawn
#define RUN_ENGINEER_APART 700.0        // Engineers this far apart where the map has room
#define RUN_ENGINEER_APART_MIN 400.0    // and at least this far apart anywhere
#define RUN_ENGINEER_NEAR_ROUTE 800.0   // where the map has room, this close to the robots' route
#define RUN_CIVILIAN_STEPS 4            // step XP at each quarter of the clock but the last

stock const char g_sRunIds[RUN_KINDS][] = { "", "@escort", "@raid", "@demolition", "@civilian", "@fort" };
stock const char g_sRunNames[RUN_KINDS][] = { "", "Escort", "Raid", "Demolition", "Civilian", "Defend the Fort" };

enum RunPhase
{
	RunPhase_Idle = 0,
	RunPhase_Armed,   // picked, waits for the first wave start
	RunPhase_Live,    // the clock runs
	RunPhase_Over     // won or lost: the result shows, then the next mission
};

enum RunEvent
{
	RunEvent_Arm = 0,
	RunEvent_WaveStart,
	RunEvent_Won,
	RunEvent_Lost,
	RunEvent_WaveFailed,
	RunEvent_NextMission,
	RunEvent_Cancel
};

/** The run kind of a menu id ("@escort"), RUN_NONE for a normal mission. */
stock int Run_KindOf(const char[] id)
{
	if (id[0] != '@')
	{
		return RUN_NONE;
	}
	for (int kind = RUN_ESCORT; kind < RUN_KINDS; kind++)
	{
		if (StrEqual(id, g_sRunIds[kind], false))
		{
			return kind;
		}
	}
	return RUN_NONE;
}

/** The phase after `event`. A run that is over stays over until the next mission. */
stock RunPhase Run_Next(RunPhase phase, RunEvent event)
{
	if (event == RunEvent_Cancel || event == RunEvent_NextMission)
	{
		return RunPhase_Idle;
	}
	switch (phase)
	{
		case RunPhase_Idle:
		{
			return event == RunEvent_Arm ? RunPhase_Armed : RunPhase_Idle;
		}
		case RunPhase_Armed:
		{
			return event == RunEvent_WaveStart ? RunPhase_Live : RunPhase_Armed;
		}
		case RunPhase_Live:
		{
			if (event == RunEvent_Won || event == RunEvent_Lost || event == RunEvent_WaveFailed)
			{
				return RunPhase_Over;
			}
			return RunPhase_Live;
		}
	}
	return RunPhase_Over;
}

/** A finished run ends the mission: nothing but the next mission follows it. */
stock bool Run_EndsMission(RunPhase phase)
{
	return phase == RunPhase_Over;
}

/** Readying up is refused while a finished run shows its result (Renown RenownMissionOverHoldsReady). */
stock bool Run_HoldsReady(RunPhase phase, bool want, bool ready)
{
	return phase == RunPhase_Over && want && !ready;
}

/** TF2's "Wave N of M" line and the final-wave map vote belong to normal missions only. */
stock bool Run_ShowsWaves(RunPhase phase)
{
	return phase == RunPhase_Idle;
}

/** One hit takes at most `share` (0.08 is 8%) of `maxHealth` (0 or less: no cap), as #1091. */
stock float Run_CapHit(float damage, int maxHealth, float share)
{
	if (share <= 0.0 || maxHealth <= 0)
	{
		return damage;
	}
	float cap = float(maxHealth) * share;
	return damage > cap ? cap : damage;
}

/** The Civilian's max health: 600 + 200 a defender, at most 2000, times the robots' x1000 damage factor. */
stock int Run_CivilianHealth(int defenders, float x1000Damage)
{
	int health = RUN_HEALTH_BASE + RUN_HEALTH_PER_DEFENDER * (defenders > 1 ? defenders : 1);
	if (health > RUN_HEALTH_MAX)
	{
		health = RUN_HEALTH_MAX;
	}
	if (x1000Damage > 1.0)
	{
		health = RoundToCeil(float(health) * x1000Damage);
	}
	return health;
}

/** Seconds of Uber the Civilian starts with: the whole head start, so the first shots never count. */
stock float Run_StartUber(float headStart)
{
	return headStart > RUN_START_UBER ? headStart : RUN_START_UBER;
}

/** A start spot is safe with no robot within 900 units and none that sees it (#285). */
stock bool Run_SafeStart(float nearestRobot, bool seen)
{
	return nearestRobot >= RUN_SAFE_DISTANCE && !seen;
}

/** Capture speed for `defenders` on a point: 1, 1.5, 1.83, 2.08, no faster past four. */
stock float Run_CaptureRate(int defenders)
{
	float rate = 0.0;
	int counted = defenders < RUN_RATE_PLAYERS ? defenders : RUN_RATE_PLAYERS;
	for (int i = 1; i <= counted; i++)
	{
		rate += 1.0 / float(i);
	}
	return rate;
}

/**
 * The capture bar (0 to 1) after `tick` seconds: a robot on the point holds it, nobody drains it
 * over `decay` seconds, defenders fill it over `seconds` at Run_CaptureRate.
 */
stock float Run_CaptureStep(float progress, int defenders, int robots, float tick, float seconds, float decay)
{
	if (robots > 0)
	{
		return progress;
	}
	if (defenders <= 0)
	{
		progress -= decay > 0.0 ? tick / decay : progress;
		return progress < 0.0 ? 0.0 : progress;
	}
	progress += tick / seconds * Run_CaptureRate(defenders);
	return progress > 1.0 ? 1.0 : progress;
}

/** Raid points on a route of `length` units: one every 800, 3 to 5; 0 when the route is too short. */
stock int Run_PointCount(float length)
{
	if (length < RUN_ROUTE_MIN)
	{
		return 0;
	}
	int count = RoundToFloor(length / RUN_POINT_SPACING);
	if (count < RUN_POINTS_MIN)
	{
		return RUN_POINTS_MIN;
	}
	return count > RUN_POINTS_MAX ? RUN_POINTS_MAX : count;
}

/** Where mark `index` of `count` sits on a route of `length`, the marks spread from `from` (share) to the end. */
stock float Run_MarkAt(float length, int index, int count, float from)
{
	if (count <= 0)
	{
		return length;
	}
	return length * (from + (1.0 - from) * float(index + 1) / float(count));
}

/** A robot sentry's health: the base times the robots' own health scale (defenders and x1000). */
stock int Run_TargetHealth(int base, float healthScale)
{
	int health = RoundToCeil(float(base) * (healthScale > 0.0 ? healthScale : 1.0));
	return health > 0 ? health : 1;
}

/** A Civilian Engineer's max health: 500 + 100 a defender past the first, at most 1200, times the x1000 damage factor. */
stock int Run_EngineerHealth(int defenders, float x1000Damage)
{
	int health = RUN_ENGINEER_HEALTH + RUN_ENGINEER_PER_DEFENDER * (defenders > 1 ? defenders - 1 : 0);
	if (health > RUN_ENGINEER_HEALTH_MAX)
	{
		health = RUN_ENGINEER_HEALTH_MAX;
	}
	if (x1000Damage > 1.0)
	{
		health = RoundToCeil(float(health) * x1000Damage);
	}
	return health;
}

/**
 * Whether an Engineer may stand at a spot `fromRobots` from the nearest robot or robots' spawn,
 * `apart` from the Engineers placed so far and `fromRoute` from the robots' route (below 0: the
 * map has no route). Never seen by a living robot. The strict pass also keeps the Engineers
 * spread out and near the route, where the robots come by; the second pass is for small maps.
 */
stock bool Run_EngineerSpotFits(float fromRobots, float apart, float fromRoute, bool seen, bool strict)
{
	if (seen || fromRobots < RUN_ENGINEER_FROM_ROBOTS)
	{
		return false;
	}
	if (!strict)
	{
		return apart >= RUN_ENGINEER_APART_MIN;
	}
	return apart >= RUN_ENGINEER_APART && fromRoute <= RUN_ENGINEER_NEAR_ROUTE;
}

/** Civilian: -1 lost (an Engineer is down), 1 won (the clock ran out with all standing), 0 going on. */
stock int Run_CivilianOutcome(int standing, int wanted, bool clockUp)
{
	if (standing < wanted)
	{
		return -1;
	}
	return clockUp ? 1 : 0;
}

/** Quarters of the Civilian clock held so far, 0 to 3: each pays the step XP, the win pays the rest. */
stock int Run_CivilianSteps(float elapsed, float seconds)
{
	if (seconds <= 0.0 || elapsed <= 0.0)
	{
		return 0;
	}
	int steps = RoundToFloor(elapsed / seconds * float(RUN_CIVILIAN_STEPS));
	return steps < RUN_CIVILIAN_STEPS - 1 ? steps : RUN_CIVILIAN_STEPS - 1;
}

/** The runs whose clock running out is a win (Civilian, Defend the Fort), not a loss. */
stock bool Run_WinsOnClock(int kind)
{
	return kind == RUN_CIVILIAN || kind == RUN_FORT;
}

/** Base XP to pay now: `want`, but never past `cap` a run (`paid` so far); cap 0 is no cap. */
stock int Run_Reward(int want, int paid, int cap)
{
	if (want <= 0)
	{
		return 0;
	}
	if (cap <= 0)
	{
		return want;
	}
	int left = cap - paid;
	if (left <= 0)
	{
		return 0;
	}
	return want < left ? want : left;
}

/** "9:05" for 545 seconds. */
stock void Run_FormatClock(int seconds, char[] out, int maxlen)
{
	if (seconds < 0)
	{
		seconds = 0;
	}
	FormatEx(out, maxlen, "%d:%02d", seconds / 60, seconds % 60);
}

/** The line under a finished run (Renown #137): "Escort won · next mission in 18 s". */
stock void Run_EndLine(char[] line, int maxlen, const char[] name, bool won, int seconds)
{
	if (seconds > 0)
	{
		FormatEx(line, maxlen, "%s %s · next mission in %d s", name, won ? "won" : "lost", seconds);
	}
	else
	{
		FormatEx(line, maxlen, "%s %s · next mission is loading", name, won ? "won" : "lost");
	}
}
