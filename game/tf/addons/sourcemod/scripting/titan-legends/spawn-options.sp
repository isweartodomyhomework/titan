// titan-legends: health and size of one forced spawn (#1081, sm_spawnlegend
// <legend> [health] [size], admin.sp). The options only change that spawn's
// gameplay: the robot gets `health` as its health (the HUD, the boss bar and
// the loot cap follow it) and `size` as its model scale (SetModelScale, so the
// hull grows with it; clamped to 0.5..3.0). The legend's configured robot
// health (scale.sp, capped by the pool) stays what the pool loses: each scored
// hit is reported as the share of the configured health it took (at most 150,
// SpawnOpts_PoolCredit) and the kill's `remaining` is the rest
// (SpawnOpts_Remaining), so a kill still takes exactly that much from the pool. A spawn with its own health is not rescaled when humans join or
// leave (Scale_Tick). The options wait for the legend they were given for
// (the neutral bot joins a moment later) and expire after
// LEGENDS_OPTS_TTL seconds or at the map change. State is per robot client,
// so several legends at once each keep their own.

#define LEGENDS_OPTS_TTL       30.0
#define LEGENDS_OPTS_SCALE_MIN 0.5
#define LEGENDS_OPTS_SCALE_MAX 3.0

/* The options of the next spawn of legend s_sPendingId (health 0 / scale 0.0 = default). */
static char s_sPendingId[32];
static int s_iPendingHealth;
static float s_fPendingScale;
static float s_fPendingAt;

/* Per legend robot: the configured (pool) robot health and the gameplay health (0 = no option). */
static int s_iPoolMax[MAXPLAYERS + 1];
static int s_iPlayMax[MAXPLAYERS + 1];
static float s_fScale[MAXPLAYERS + 1];
/** Pool damage reported for the robot so far (SpawnOpts_PoolCredit). */
static int s_iPoolTaken[MAXPLAYERS + 1];

/** Health argument: a whole number 1..LEGENDS_ROBOT_MAX, or 0 / "-" for the default; -1 when not valid. */
int SpawnOpts_ParseHealth(const char[] arg)
{
	if (StrEqual(arg, "-"))
	{
		return 0;
	}
	int value;
	if (StringToIntEx(arg, value) != strlen(arg) || value < 0 || value > LEGENDS_ROBOT_MAX)
	{
		return -1;
	}
	return value;
}

/** Size argument: a model scale clamped to 0.5..3.0, or 0 / "-" for the default; -1.0 when not a number. */
float SpawnOpts_ParseScale(const char[] arg)
{
	if (StrEqual(arg, "-"))
	{
		return 0.0;
	}
	float value;
	if (arg[0] == '\0' || StringToFloatEx(arg, value) != strlen(arg) || value < 0.0)
	{
		return -1.0;
	}
	if (value == 0.0)
	{
		return 0.0;
	}
	if (value < LEGENDS_OPTS_SCALE_MIN)
	{
		return LEGENDS_OPTS_SCALE_MIN;
	}
	return value > LEGENDS_OPTS_SCALE_MAX ? LEGENDS_OPTS_SCALE_MAX : value;
}

/** A number argument of sm_spawnlegend (health or size), not a legend name. */
bool SpawnOpts_IsNumber(const char[] arg)
{
	if (StrEqual(arg, "-"))
	{
		return true;
	}
	float value;
	return arg[0] != '\0' && StringToFloatEx(arg, value) == strlen(arg);
}

/** The next spawn of `legendId` takes these options (0 = default); cleared with ("", 0, 0.0). */
void SpawnOpts_SetNext(const char[] legendId, int health, float scale)
{
	strcopy(s_sPendingId, sizeof(s_sPendingId), legendId);
	s_iPendingHealth = health;
	s_fPendingScale = scale;
	s_fPendingAt = GetEngineTime();
}

void SpawnOpts_Reset()
{
	SpawnOpts_SetNext("", 0, 0.0);
}

/**
 * Spawn_Promote: the robot health of `client` becoming `legend`, from the
 * configured one (`configured`, Scale_SpawnHealth). Takes the pending options
 * when they were given for this legend.
 */
int SpawnOpts_Health(int client, const Legend legend, int configured)
{
	s_iPoolMax[client] = configured;
	s_iPlayMax[client] = 0;
	s_fScale[client] = 0.0;
	s_iPoolTaken[client] = 0;
	if (s_sPendingId[0] != '\0' && StrEqual(s_sPendingId, legend.id)
		&& GetEngineTime() - s_fPendingAt <= LEGENDS_OPTS_TTL)
	{
		s_iPlayMax[client] = s_iPendingHealth;
		s_fScale[client] = s_fPendingScale;
	}
	SpawnOpts_Reset();
	return s_iPlayMax[client] > 0 ? s_iPlayMax[client] : configured;
}

/** Spawn_Promote: the model scale of `client`, its option or `fallback` (the default size). */
float SpawnOpts_Scale(int client, float fallback)
{
	return s_fScale[client] > 0.0 ? s_fScale[client] : fallback;
}

/** The legend robot `client` has its own health: no rescale for the humans (Scale_Tick). */
bool SpawnOpts_HealthFixed(int client)
{
	return s_iPlayMax[client] > 0;
}

/** Robot health of `client` (0..its own health) in configured units: the same share of the configured health. */
static int SpawnOpts_PoolUnits(int client, int health)
{
	if (health > s_iPlayMax[client])
	{
		health = s_iPlayMax[client];
	}
	if (health <= 0)
	{
		return 0;
	}
	return RoundToFloor(float(health) * float(s_iPoolMax[client]) / float(s_iPlayMax[client]) + 0.5);
}

/**
 * Fight_OnTakeDamage: the pool damage of a scored hit of `credited` on
 * `client` at `health`. Without options the hit itself; with its own health
 * the configured health it stands for, at most LEGENDS_HIT_CAP per hit (the
 * rest of a kill goes in `remaining`, SpawnOpts_Remaining).
 */
int SpawnOpts_PoolCredit(int client, int health, int credited)
{
	if (s_iPlayMax[client] <= 0 || s_iPoolMax[client] <= 0)
	{
		return credited;
	}
	int share = SpawnOpts_PoolUnits(client, health) - SpawnOpts_PoolUnits(client, health - credited);
	int cap = RoundFloat(LEGENDS_HIT_CAP);
	if (share > cap)
	{
		share = cap;
	}
	if (share > s_iPoolMax[client] - s_iPoolTaken[client])
	{
		share = s_iPoolMax[client] - s_iPoolTaken[client];
	}
	share = share < 0 ? 0 : share;
	s_iPoolTaken[client] += share;
	return share;
}

/**
 * Fight_Killed: `remaining` of the kill of `client`. Without options
 * `remaining` (Legends_Remaining); with its own health the configured health
 * the reported hits did not take, so a kill takes exactly the configured health.
 */
int SpawnOpts_Remaining(int client, int remaining)
{
	if (s_iPlayMax[client] <= 0 || s_iPoolMax[client] <= 0)
	{
		return remaining;
	}
	int left = s_iPoolMax[client] - s_iPoolTaken[client];
	return left < 0 ? 0 : left;
}
