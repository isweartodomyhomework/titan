// titan-mvm: the pure rules of the Defend the Fort run (#1142, ported from renowntf/renown#185)
// and of its health on TF2's boss bar (copied from titan-missions/sidequest-rules.sp, #1092, so
// the run does not need side quests switched on). No game state here:
// tests/test-titan-mvm-runs.sp includes this file on its own.

// Health: 2500 and 500 more a defender, at most 8000, times the robots' x1000 damage factor.
#define RUN_FORT_HEALTH 2500
#define RUN_FORT_PER_DEFENDER 500
#define RUN_FORT_HEALTH_MAX 8000

// Where it stands: on the nav mesh around the bomb hatch, clear of the hatch itself.
#define RUN_FORT_NEAR 160.0         // at least this far from the hatch's middle
#define RUN_FORT_CLEAR 96.0         // and this far past the hatch's edge
#define RUN_FORT_RING 500.0         // at most this much farther out
#define RUN_FORT_RISE 160.0         // at most this far above or below the hatch

// The robots' siege, per second at the robots' own damage scale: a robot in reach hits it, one
// that sees it from farther shoots it, a Tank on it crushes it. A giant counts 4 times.
#define RUN_FORT_REACH 220.0
#define RUN_FORT_SIGHT 900.0
#define RUN_FORT_TANK_REACH 400.0
#define RUN_FORT_DPS_REACH 15.0
#define RUN_FORT_DPS_SIGHT 2.0
#define RUN_FORT_DPS_TANK 100.0
#define RUN_FORT_GIANT 4.0

// A Sentry Buster blowing up this close takes a fifth of its max health.
#define RUN_FORT_BUSTER_RADIUS 320.0
#define RUN_FORT_BUSTER_SHARE 0.2

// Heavy damage: a tenth of its max health in 5 s warns everyone, at most every 15 s.
#define RUN_FORT_HEAVY_SHARE 0.1
#define RUN_FORT_HEAVY_WINDOW 5.0
#define RUN_FORT_ALERT_GAP 15.0

#define RUN_FORT_NONE 0             // Run_FortReach: out of reach and out of sight
#define RUN_FORT_SHOOTS 1           // sees it: shoots it
#define RUN_FORT_HITS 2             // in reach: hits it

/** The fort's max health: 2500 + 500 a defender, at most 8000, times the robots' x1000 damage factor. */
stock int Run_FortHealth(int defenders, float x1000Damage)
{
	int health = RUN_FORT_HEALTH + RUN_FORT_PER_DEFENDER * (defenders > 1 ? defenders : 1);
	if (health > RUN_FORT_HEALTH_MAX)
	{
		health = RUN_FORT_HEALTH_MAX;
	}
	if (x1000Damage > 1.0)
	{
		health = RoundToCeil(float(health) * x1000Damage);
	}
	return health;
}

/** How close to the hatch's middle the fort may stand: past its edge (`halfSize`) and never under RUN_FORT_NEAR. */
stock float Run_FortNear(float halfSize)
{
	float near = halfSize + RUN_FORT_CLEAR;
	return near > RUN_FORT_NEAR ? near : RUN_FORT_NEAR;
}

/** What a robot `distance` away does to the fort: hits it in reach, shoots it in sight range when it sees it (`seen`). */
stock int Run_FortReach(float distance, bool seen)
{
	if (distance <= RUN_FORT_REACH)
	{
		return RUN_FORT_HITS;
	}
	return seen && distance <= RUN_FORT_SIGHT ? RUN_FORT_SHOOTS : RUN_FORT_NONE;
}

/** How many robots one counts as in the siege: a giant 4. */
stock float Run_FortWeight(bool giant)
{
	return giant ? RUN_FORT_GIANT : 1.0;
}

/**
 * The siege damage of one `tick` (seconds): `reach` and `sight` are the robots hitting and
 * shooting it (giants weighed), `tanks` the Tanks on it, `damageScale` the robots' own damage
 * scale (defenders and x1000; 0 or less counts as 1).
 */
stock float Run_FortSiege(float reach, float sight, int tanks, float damageScale, float tick)
{
	if (tick <= 0.0)
	{
		return 0.0;
	}
	float dps = reach * RUN_FORT_DPS_REACH + sight * RUN_FORT_DPS_SIGHT + float(tanks > 0 ? tanks : 0) * RUN_FORT_DPS_TANK;
	return dps * (damageScale > 0.0 ? damageScale : 1.0) * tick;
}

/** A Sentry Buster blowing up `distance` away: a fifth of `most` in its radius, else nothing. */
stock int Run_FortBusterHit(float distance, int most)
{
	if (most <= 0 || distance > RUN_FORT_BUSTER_RADIUS)
	{
		return 0;
	}
	return RoundToCeil(float(most) * RUN_FORT_BUSTER_SHARE);
}

/** Heavy damage: `lost` in the window is at least `share` of `most`. */
stock bool Run_FortHeavy(int lost, int most, float share)
{
	return lost > 0 && most > 0 && float(lost) >= float(most) * share;
}

/** A new heavy damage alert may go out at `now`: none yet (`last` below 0) or `gap` seconds since the last. */
stock bool Run_FortAlertReady(float now, float last, float gap)
{
	return last < 0.0 || now - last >= gap;
}

/** Defend the Fort: -1 lost (the fort is down), 1 won (the clock ran out with it standing), 0 going on. */
stock int Run_FortOutcome(int health, bool clockUp)
{
	if (health <= 0)
	{
		return -1;
	}
	return clockUp ? 1 : 0;
}

/** Percent (0 to 100) of the fort's health left, at least 1 while it stands. */
stock int Run_FortPercent(int health, int most)
{
	if (health <= 0 || most <= 0)
	{
		return 0;
	}
	if (health >= most)
	{
		return 100;
	}
	int percent = health * 100 / most;
	return percent < 1 ? 1 : percent;
}

/** Boss bar (#1092): TF2's byte (0..255) for `health` of `most`, at least 1 while it stands, full when over its max. */
stock int Run_BarByte(int health, int most)
{
	if (health <= 0)
	{
		return 0;
	}
	if (most <= 0 || health >= most)
	{
		return 255;
	}
	int value = RoundToFloor(float(health) * 255.0 / float(most) + 0.5);
	return value < 1 ? 1 : value;
}

/**
 * Boss bar: may the run write it? Not while TF2's own boss (a Tank, a MONOCULUS) is alive, nor
 * while something else (a side quest, a titan legend) shows a value (`current`) that is not the
 * run's own last write (`written`).
 */
stock bool Run_BarFree(int current, int written, bool valveBoss)
{
	return !valveBoss && (current == 0 || current == written);
}
