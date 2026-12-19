// titan-legends: the pure part of the legend fight (no game state): class
// names, giant robot models, the weapon slot of an item, the legend picked to
// spawn, the per-hit cap and the health a kill reports. Included by
// titan-legends.sp before globals.sp, and by tests/test-titan-legends.sp,
// which runs these functions inside SourceMod. Needs <sourcemod> first.
// Classes are TFClassType values as int (1 scout … 9 engineer, 0 unknown),
// so this file does not need <tf2>.

/** Most damage one hit scores and deals (titan-seasonal/boss.sp MAX_BOSS_DAMAGE, contract LEGEND_HIT_CAP). */
#define LEGENDS_HIT_CAP 150.0
/** Largest robot a server may report as killed (contract LEGEND_ROBOT_MAX). */
#define LEGENDS_ROBOT_MAX 200000

/** API class keys (contract LEGEND_CLASSES), indexed by TFClassType. */
static const char g_sLegendClassKeys[][] =
{
	"", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer"
};

/** Giant robot model of each class (the boss model where TF2 has one). */
static const char g_sLegendRobotModels[][] =
{
	"",
	"models/bots/scout_boss/bot_scout_boss.mdl",
	"models/bots/sniper/bot_sniper.mdl",
	"models/bots/soldier_boss/bot_soldier_boss.mdl",
	"models/bots/demo_boss/bot_demo_boss.mdl",
	"models/bots/medic/bot_medic.mdl",
	"models/bots/heavy_boss/bot_heavy_boss.mdl",
	"models/bots/pyro_boss/bot_pyro_boss.mdl",
	"models/bots/spy/bot_spy.mdl",
	"models/bots/engineer/bot_engineer.mdl"
};

#define LEGENDS_CLASS_SPY      8

/**
 * Law codes that hit the legend at the front, on every server (contract
 * isLegendPlayCode: the damage table of @hype/contracts/legends-damage and the
 * weak points). Not boss_damage: a hit on the robot is `legend:<legendId>`.
 */
static const char g_sLegendPlayCodes[][] =
{
	"kill", "assist", "capture_point", "capture_flag", "capture_block", "reset_bomb",
	"destroy_building", "revive_player", "destroy_tank", "heal",
	"kill_airborne", "headshot_damage", "kill_crit", "direct_projectile", "stun", "deflect", "ignite"
};

/** True for a Law code the server turns into damage on the front legend. */
bool Legends_IsPlayCode(const char[] code)
{
	for (int i = 0; i < sizeof(g_sLegendPlayCodes); i++)
	{
		if (StrEqual(code, g_sLegendPlayCodes[i]))
		{
			return true;
		}
	}
	return false;
}

/** Powers (contract LEGEND_POWERS), by key. */
enum
{
	LegendPower_None = 0,
	LegendPower_SentryNest,
	LegendPower_RocketJump,
	LegendPower_Larper,
	LegendPower_ArrowVolley,
	LegendPower_RevengeCrits,
	LegendPower_Cloak,
	LegendPower_Kritzkrieg,
	LegendPower_Brawl,
	LegendPower_Mimic
};

static const char g_sLegendPowerKeys[][] =
{
	"none", "sentryNest", "rocketJump", "larper", "arrowVolley", "revengeCrits", "cloak",
	"kritzkrieg", "brawl", "mimic"
};

/** Powers `mimic` may borrow: the ones that work with any class and any weapon. */
static const int g_iLegendMimicPowers[] =
{
	LegendPower_SentryNest, LegendPower_RocketJump, LegendPower_ArrowVolley,
	LegendPower_RevengeCrits, LegendPower_Cloak, LegendPower_Kritzkrieg, LegendPower_Brawl,
	LegendPower_Larper
};

static const char g_sLegendPowerNames[][] =
{
	"", "Sentry Nest", "Rocket Jump", "The Larper", "Arrow Volley", "Revenge Crits", "Cloak",
	"Kritzkrieg", "Brawl", "Mimic"
};

/** The power `mimic` borrows for a roll in [0, 1); never mimic or none. */
int Legends_MimicPower(float roll)
{
	int i = RoundToFloor(roll * float(sizeof(g_iLegendMimicPowers)));
	if (i < 0)
	{
		i = 0;
	}
	if (i >= sizeof(g_iLegendMimicPowers))
	{
		i = sizeof(g_iLegendMimicPowers) - 1;
	}
	return g_iLegendMimicPowers[i];
}

/** A power's name in plain words, for chat. */
void Legends_PowerName(int power, char[] name, int maxlen)
{
	strcopy(name, maxlen, power > 0 && power < sizeof(g_sLegendPowerNames) ? g_sLegendPowerNames[power] : "");
}

/** Power of an API power key; an unknown key is no power. `barrage` (the old key, #973) is The Larper. */
int Legends_PowerFromKey(const char[] key)
{
	if (StrEqual(key, "barrage"))
	{
		return LegendPower_Larper;
	}
	for (int i = 1; i < sizeof(g_sLegendPowerKeys); i++)
	{
		if (StrEqual(key, g_sLegendPowerKeys[i]))
		{
			return i;
		}
	}
	return LegendPower_None;
}

/** TFClassType (as int) of an API class key, 0 when unknown or empty. */
int Legends_ClassFromKey(const char[] key)
{
	for (int i = 1; i < sizeof(g_sLegendClassKeys); i++)
	{
		if (StrEqual(key, g_sLegendClassKeys[i], false))
		{
			return i;
		}
	}
	return 0;
}

/** Giant robot model of a class; false (empty) for an unknown class. */
bool Legends_RobotModel(int classType, char[] model, int maxlen)
{
	model[0] = '\0';
	if (classType <= 0 || classType >= sizeof(g_sLegendRobotModels))
	{
		return false;
	}
	strcopy(model, maxlen, g_sLegendRobotModels[classType]);
	return true;
}

/**
 * Weapon slot (GetPlayerWeaponSlot / TF2_RemoveWeaponSlot) of an item from its
 * loadout slot (tf_econ_data: 0 primary, 1 secondary, 2 melee, 4 building,
 * 5 pda, 6 pda2). The spy's revolver is a "secondary" item in weapon slot 0
 * and its sapper a "building" item in slot 1. -1 when the item is not a
 * weapon we hand out (cosmetic, action or taunt slots).
 */
int Legends_WeaponSlot(int classType, int loadoutSlot)
{
	if (classType == LEGENDS_CLASS_SPY)
	{
		switch (loadoutSlot)
		{
			case 1: return 0;
			case 4: return 1;
		}
	}
	switch (loadoutSlot)
	{
		case 0, 1, 2: return loadoutSlot;
		case 5: return 3;
		case 6: return 4;
	}
	return -1;
}

/** A MongoDB ObjectId (24 hex characters), the only legend id the API accepts. */
bool Legends_IsObjectId(const char[] id)
{
	int len = strlen(id);
	if (len != 24)
	{
		return false;
	}
	for (int i = 0; i < len; i++)
	{
		int c = id[i];
		if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')))
		{
			return false;
		}
	}
	return true;
}

/**
 * Index of the legend to spawn (#871): a random one of the candidates that can
 * fight (a known class and pool health left), never `lastSlot` (the legend this
 * server fought last) while another one can fight. Every awake legend the API
 * lists can come up, wave after wave, with no daily lock to one legend. `roll`
 * is any random number (GetURandomInt()); the same roll gives the same pick.
 * -1 when none can fight.
 */
int Legends_PickIndex(const int[] slots, const bool[] canFight, int count, int lastSlot, int roll)
{
	int fresh = 0, any = 0;
	for (int i = 0; i < count; i++)
	{
		if (canFight[i])
		{
			any++;
			if (slots[i] != lastSlot)
			{
				fresh++;
			}
		}
	}
	if (any == 0)
	{
		return -1;
	}
	bool avoidLast = fresh > 0;
	int pick = (roll & 0x7FFFFFFF) % (avoidLast ? fresh : any);
	for (int i = 0; i < count; i++)
	{
		if (!canFight[i] || (avoidLast && slots[i] == lastSlot))
		{
			continue;
		}
		if (pick == 0)
		{
			return i;
		}
		pick--;
	}
	return -1;
}

/** Base health of a class (TF2), 0 for an unknown class. */
int Legends_ClassBaseHealth(int classType)
{
	switch (classType)
	{
		case 3: return 200;
		case 4, 7: return 175;
		case 5: return 150;
		case 6: return 300;
		case 1, 2, 8, 9: return 125;
	}
	return 0;
}

/** One hit, capped at LEGENDS_HIT_CAP (never negative). */
float Legends_CapHit(float damage)
{
	if (damage < 0.0)
	{
		return 0.0;
	}
	return damage > LEGENDS_HIT_CAP ? LEGENDS_HIT_CAP : damage;
}

/** Damage a hit scores on the pool: the capped hit, at most the robot's health left. */
int Legends_Credit(float capped, int health)
{
	int points = RoundFloat(capped);
	if (points > health)
	{
		points = health;
	}
	return points < 0 ? 0 : points;
}

/**
 * Health of the robot on this server: the legend's robot health, never more
 * than the pool has left (so the robot holding the last points is the final
 * blow), at least 1, at most LEGENDS_ROBOT_MAX.
 */
int Legends_RobotHealth(int robotHealth, int poolHealth)
{
	int health = robotHealth < poolHealth ? robotHealth : poolHealth;
	if (health > LEGENDS_ROBOT_MAX)
	{
		health = LEGENDS_ROBOT_MAX;
	}
	return health < 1 ? 1 : health;
}

/**
 * `remaining` of `legend.killed`: the robot health no scored hit took. The
 * fatal hit records it (`fatalRemaining`, 0 when a player's hit emptied the
 * robot, its health when a kill trigger did); a death that skipped the damage
 * hooks (slay) reports the last known health. Clamped to [0, robotHealth].
 */
int Legends_Remaining(int fatalRemaining, int lastHealth, int robotHealth)
{
	int remaining = fatalRemaining >= 0 ? fatalRemaining : lastHealth;
	if (remaining > robotHealth)
	{
		remaining = robotHealth;
	}
	return remaining < 0 ? 0 : remaining;
}

/**
 * A wave window whose legend is gone opens again for the next one (#910): only
 * in a mission of one wave (`maxWaves` 1, usually long), `interval` seconds
 * after the last legend left (`sinceGone`). An interval of 0 or less turns it
 * off; a mission of several waves keeps one legend per wave.
 */
bool Legends_RespawnDue(int maxWaves, float interval, float sinceGone)
{
	return maxWaves == 1 && interval > 0.0 && sinceGone >= interval;
}

/* --------------------------- scaling (#862, #1052) --------------------------- */

/** The mode a legend fights in: the MvM difficulty, Attack on Teufort or a normal server. */
enum
{
	LegendMode_Normal = 0,
	LegendMode_Intermediate,
	LegendMode_Advanced,
	LegendMode_Expert,
	LegendMode_666,
	LegendMode_Aot,
	LegendMode_Pub,
	LegendMode_Count
}

/** Server log names of each mode: the kind of server, then the MvM difficulty. */
static const char g_sLegendModeKinds[][] = { "mvm", "mvm", "mvm", "mvm", "mvm", "aot", "normal" };
static const char g_sLegendModeDifficulty[][] = { "normal", "intermediate", "advanced", "expert", "666", "none", "none" };

/** "mvm", "aot" or "normal" for a LegendMode_* value (the server log line). */
void Legends_ModeKind(int mode, char[] out, int maxlen)
{
	if (mode < 0 || mode >= LegendMode_Count)
	{
		mode = LegendMode_Pub;
	}
	strcopy(out, maxlen, g_sLegendModeKinds[mode]);
}

/** The MvM difficulty of a LegendMode_* value, "none" outside MvM. */
void Legends_ModeDifficulty(int mode, char[] out, int maxlen)
{
	if (mode < 0 || mode >= LegendMode_Count)
	{
		mode = LegendMode_Pub;
	}
	strcopy(out, maxlen, g_sLegendModeDifficulty[mode]);
}

/**
 * The difficulty a word of a mission name says (titan-mvm Catalog_TierOf):
 * digits around it do not count ("adv1" is advanced); "666" only as the first
 * word. -1 when the word names no difficulty.
 */
static int Legends_TierOfWord(const char[] word, int index)
{
	int len = strlen(word);
	int first = 0, last = len - 1;
	while (first < len && IsCharNumeric(word[first]))
	{
		first++;
	}
	while (last >= first && IsCharNumeric(word[last]))
	{
		last--;
	}
	if (first > last)
	{
		return index == 0 && StrEqual(word, "666") ? LegendMode_666 : -1;
	}
	char core[32];
	int n = 0;
	for (int i = first; i <= last && n < sizeof(core) - 1; i++)
	{
		core[n++] = word[i];
	}
	core[n] = '\0';
	if (StrEqual(core, "norm", false) || StrEqual(core, "normal", false) || StrEqual(core, "easy", false))
	{
		return LegendMode_Normal;
	}
	if (StrEqual(core, "int", false) || StrEqual(core, "intermediate", false))
	{
		return LegendMode_Intermediate;
	}
	if (StrEqual(core, "adv", false) || StrEqual(core, "advanced", false))
	{
		return LegendMode_Advanced;
	}
	if (StrEqual(core, "exp", false) || StrEqual(core, "expert", false))
	{
		return LegendMode_Expert;
	}
	return -1;
}

/**
 * The MvM difficulty (LegendMode_Normal … LegendMode_666) of a mission
 * (popfile name without path or extension) on `map`, the way titan-mvm's
 * catalogue reads it: the words (split on "_" and spaces, since community
 * missions write a title like "Int Anomalous Materials") after the map name
 * (else after "mvm_"), the first that names a difficulty. A mission that names
 * none is Normal.
 */
int Legends_MissionTier(const char[] mission, const char[] map)
{
	int start = 0;
	int mapLen = strlen(map);
	if (mapLen > 0 && strncmp(mission, map, mapLen, false) == 0)
	{
		start = mapLen;
	}
	else if (strncmp(mission, "mvm_", 4, false) == 0)
	{
		start = 4;
	}
	char word[32];
	int len = 0, index = 0;
	int total = strlen(mission);
	for (int i = start; i <= total; i++)
	{
		if (i < total && mission[i] != '_' && mission[i] != ' ')
		{
			if (len < sizeof(word) - 1)
			{
				word[len++] = mission[i];
			}
			continue;
		}
		word[len] = '\0';
		if (len > 0)
		{
			int tier = Legends_TierOfWord(word, index);
			if (tier != -1)
			{
				return tier;
			}
			index++;
		}
		len = 0;
	}
	return LegendMode_Normal;
}

/**
 * The legend's robot health for the humans in the fight and the mode (#862,
 * #1052): the roster's robot health times (1 + perHuman x humans) times the
 * mode's multiplier. Humans count up to `humanCap`. With perHuman 0.5 that is
 * (2 + humans) / 2: 1.5x alone, 6x with 10 players. At least 1, at most
 * LEGENDS_ROBOT_MAX; Legends_RobotHealth then caps it by the pool.
 */
int Legends_ScaledRobotHealth(int robotHealth, int humans, float perHuman, int humanCap, float modeMult)
{
	if (humans < 0)
	{
		humans = 0;
	}
	if (humanCap >= 0 && humans > humanCap)
	{
		humans = humanCap;
	}
	if (perHuman < 0.0)
	{
		perHuman = 0.0;
	}
	if (modeMult < 0.0)
	{
		modeMult = 0.0;
	}
	float health = float(robotHealth) * (1.0 + perHuman * float(humans)) * modeMult;
	if (health >= float(LEGENDS_ROBOT_MAX))
	{
		return LEGENDS_ROBOT_MAX;
	}
	int rounded = RoundToFloor(health + 0.5);
	return rounded < 1 ? 1 : rounded;
}

/**
 * Seconds between legends (#910's one-wave interval, a normal server's
 * cadence) for the humans in the fight (#1052): `base` / (1 + perHuman x the
 * humans past the first), never under `minimum` (unless `base` is) and never
 * over `base`. A base of 0 or less (off) stays as it is.
 */
float Legends_ScaledInterval(float base, int humans, float perHuman, int humanCap, float minimum)
{
	if (base <= 0.0)
	{
		return base;
	}
	if (humanCap >= 0 && humans > humanCap)
	{
		humans = humanCap;
	}
	int extra = humans > 1 ? humans - 1 : 0;
	if (perHuman < 0.0)
	{
		perHuman = 0.0;
	}
	float interval = base / (1.0 + perHuman * float(extra));
	if (interval < minimum)
	{
		interval = minimum;
	}
	return interval > base ? base : interval;
}

/**
 * The legend's health when its robot health changes mid-fight (a human joined
 * or left, #1052): the same fraction of the new maximum, from 1 to `newMax`.
 */
int Legends_RescaleHealth(int health, int oldMax, int newMax)
{
	if (newMax < 1)
	{
		return 1;
	}
	if (oldMax < 1)
	{
		return newMax;
	}
	int scaled = RoundToFloor(float(health) * float(newMax) / float(oldMax) + 0.5);
	if (scaled > newMax)
	{
		scaled = newMax;
	}
	return scaled < 1 ? 1 : scaled;
}

/* ----------------------------- sides (#862) ----------------------------------- */

/**
 * The side (2 RED, 3 BLU) the legend joins on a robot server (#862): the
 * robots' side, the one with no humans. Machine Attacks and Attack on Teufort's
 * defend mode keep the humans on RED, so the robots are BLU; when the humans
 * play BLU on Attack on Teufort the robots are RED. With humans on both sides
 * it stays BLU.
 */
int Legends_RobotSide(int redHumans, int bluHumans)
{
	return bluHumans > 0 && redHumans == 0 ? 2 : 3;
}

/** The other team of RED (2) or BLU (3). */
int Legends_OtherTeam(int team)
{
	return team == 2 ? 3 : 2;
}

/**
 * While a neutral legend is out the server turns friendly fire on (#862) so
 * both teams can hurt it; this says which hits stay blocked: a hit between two
 * players or buildings of the same team (2 or 3), not to oneself, with no
 * legend on either end.
 */
bool Legends_NeutralBlocks(int attackerTeam, int victimTeam, bool legendInvolved, bool self)
{
	return !self && !legendInvolved && attackerTeam >= 2 && attackerTeam == victimTeam;
}

/**
 * The side a neutral legend fights on next (#862), so it hunts both teams
 * fairly: it turns on the team of the nearest player it sees
 * (`nearestTeam`, 0 when it sees none) and, seeing nobody, it changes sides
 * after `maxSide` seconds. Never sooner than `minGap` seconds after the last
 * change (`sinceChange`).
 */
int Legends_NeutralSide(int team, int nearestTeam, float sinceChange, float minGap, float maxSide)
{
	if (sinceChange < minGap)
	{
		return team;
	}
	if (nearestTeam >= 2)
	{
		return nearestTeam == team ? Legends_OtherTeam(team) : team;
	}
	return sinceChange >= maxSide ? Legends_OtherTeam(team) : team;
}

/** The team a neutral legend's bot joins (#862): the one with fewer players, RED on a tie. */
int Legends_NeutralStartTeam(int redPlayers, int bluPlayers)
{
	return bluPlayers < redPlayers ? 3 : 2;
}

/**
 * A normal server's next neutral legend is due (#862): none out, the cadence
 * on (`interval` above 0), at least `minHumans` humans, and `interval`
 * seconds since the last one left (or since the map started).
 */
bool Legends_NormalDue(float sinceLast, float interval, int humans, int minHumans, bool bossOut)
{
	return !bossOut && interval > 0.0 && humans >= minHumans && sinceLast >= interval;
}

/** The tf_bot_add class name of a TFClassType value, "" for an unknown class. */
void Legends_BotClassName(int classType, char[] out, int maxlen)
{
	switch (classType)
	{
		case 1: strcopy(out, maxlen, "scout");
		case 2: strcopy(out, maxlen, "sniper");
		case 3: strcopy(out, maxlen, "soldier");
		case 4: strcopy(out, maxlen, "demoman");
		case 5: strcopy(out, maxlen, "medic");
		case 6: strcopy(out, maxlen, "heavyweapons");
		case 7: strcopy(out, maxlen, "pyro");
		case 8: strcopy(out, maxlen, "spy");
		case 9: strcopy(out, maxlen, "engineer");
		default: strcopy(out, maxlen, "");
	}
}
