// titan-missions: side quest rules (#865, #670) with no game state, ported
// from Renown's sidequest_rules.inc (crit window #1089, no upgrades #1090,
// boss bar #1092). Tested alone by
// tests/test-titan-missions-sidequests.sp. Everything here is `stock`: the
// plugin and the test each use their own part.

#define SQ_KIND_NONE -1
#define SQ_KIND_ESCORT 0
#define SQ_KIND_PROTECT 1
#define SQ_KIND_DEFEND 2
#define SQ_KIND_DESTROY 3
#define SQ_KIND_CAPTURE 4
#define SQ_KIND_EXTRACT 5 // #1084
#define SQ_KIND_LINE 6    // #1085
#define SQ_KIND_CRITS 7   // #1089
#define SQ_KIND_NOUPGRADES 8 // #1090, MvM only
#define SQ_KIND_GIANT 9      // #1086, MvM only
#define SQ_KIND_MONEY 10     // #1087, MvM only
#define SQ_KIND_BUSTER 11    // #1088, MvM only
// 12 to 23 are kept for Engineer 5's kinds (#941 and the PvP block of #1186);
// their id is empty until then, so nothing parses or draws them.
#define SQ_KIND_DEFUSE 24    // #1180
#define SQ_KIND_TANK 25      // #1182, MvM only
#define SQ_KIND_SNIPER 26    // #1183, MvM only
#define SQ_KIND_SUPPLY 27    // #1185, never on CTF maps
#define SQ_KIND_LASTSTAND 28 // #1187
#define SQ_KIND_COUNT 29

// The crit window's boost (#1089): TF2's crit canteen glow or the Buff Banner's mini-crits.
#define SQ_CRITS_FULL 1
#define SQ_CRITS_MINI 2

stock char g_sSqKindIds[SQ_KIND_COUNT][] = { "escort", "protect", "defend", "destroy", "capture", "extract", "line", "crits", "noupgrades",
	"giant", "money", "buster",
	"", "", "", "", "", "", "", "", "", "", "", "",
	"defuse", "tank", "sniper", "supply", "laststand" };
stock char g_sSqKindTitles[SQ_KIND_COUNT][] = { "ESCORT THE CIVILIAN", "PROTECT THE ENGINEERS", "DEFEND THE SPOT", "DESTROY", "CAPTURE AND HOLD",
	"REACH EXTRACTION", "HOLD THE LINE", "CRIT WINDOW", "NO UPGRADES ROUND",
	"GIANT HUNT", "MONEY MAGNET", "STOP THE SENTRY BUSTER",
	"", "", "", "", "", "", "", "", "", "", "", "",
	"DEFUSE THE BOMB", "STOP THE ROGUE TANK", "SNIPER NEST", "SUPPLY RUN", "LAST STAND" };

// Classes by TFClassType, for "Destroy 1 Heavy" and "Destroy 6 Heavies".
stock char g_sSqClassNames[10][] = { "Enemy", "Scout", "Sniper", "Soldier", "Demoman", "Medic", "Heavy", "Pyro", "Spy", "Engineer" };
stock char g_sSqClassPlurals[10][] = { "Enemies", "Scouts", "Snipers", "Soldiers", "Demomen", "Medics", "Heavies", "Pyros", "Spies", "Engineers" };

stock int SideQuest_KindFromId(const char[] id)
{
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		if (g_sSqKindIds[kind][0] != '\0' && StrEqual(id, g_sSqKindIds[kind], false))
		{
			return kind;
		}
	}
	return SQ_KIND_NONE;
}

/** "escort,defend" to one bit a kind. Unknown names are left out. */
stock int SideQuest_ParseKinds(const char[] list)
{
	char parts[SQ_KIND_COUNT + 3][16];
	int count = ExplodeString(list, ",", parts, sizeof(parts), sizeof(parts[]));
	int bits = 0;
	for (int i = 0; i < count; i++)
	{
		TrimString(parts[i]);
		int kind = SideQuest_KindFromId(parts[i]);
		if (kind != SQ_KIND_NONE)
		{
			bits |= 1 << kind;
		}
	}
	return bits;
}

/**
 * One of the kinds in `feasible` (one bit a kind), never `last`: the same kind
 * never runs twice in a row. `roll` picks among them. SQ_KIND_NONE when none.
 */
stock int SideQuest_PickKind(int feasible, int last, int roll)
{
	int choices[SQ_KIND_COUNT];
	int count = 0;
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		if ((feasible & (1 << kind)) != 0 && kind != last)
		{
			choices[count++] = kind;
		}
	}
	if (count == 0)
	{
		return SQ_KIND_NONE;
	}
	return choices[(roll < 0 ? -roll : roll) % count];
}

/** `base`, and `perHuman` more for every human past the first, at least 1, at most `most` (0: no cap). */
stock int SideQuest_ScaledCount(int base, int perHuman, int humans, int most)
{
	int count = base + perHuman * (humans > 1 ? humans - 1 : 0);
	if (most > 0 && count > most)
	{
		count = most;
	}
	return count < 1 ? 1 : count;
}

/**
 * Capture and hold: the hold grows while only the owners stand in the zone,
 * stays while the enemy contests it, and slips back at half speed when empty.
 */
stock float SideQuest_CaptureStep(float held, int owners, int enemies, float elapsed)
{
	if (owners > 0 && enemies == 0)
	{
		held += elapsed;
	}
	else if (owners == 0 && enemies == 0)
	{
		held -= elapsed * 0.5;
	}
	return held < 0.0 ? 0.0 : held;
}

/**
 * Defend: the spot (100 to 0) drops `drain` a second for every enemy standing
 * in it while no owner does, and `idleDrain` a second while nobody guards it.
 * Any owner in the zone stops the drop. At 0 the spot is lost.
 */
stock float SideQuest_DefendStep(float spot, int owners, int enemies, float drain, float idleDrain, float elapsed)
{
	if (owners == 0)
	{
		spot -= enemies > 0 ? drain * float(enemies) * elapsed : idleDrain * elapsed;
	}
	return spot < 0.0 ? 0.0 : spot;
}

/** The class with the most players (index TFClassType), 0 when none has any. */
stock int SideQuest_MostCommonClass(const int counts[10])
{
	int best = 0;
	for (int cls = 1; cls < 10; cls++)
	{
		if (counts[cls] > 0 && (best == 0 || counts[cls] > counts[best]))
		{
			best = cls;
		}
	}
	return best;
}

/** "4:07". */
stock void SideQuest_FormatClock(int seconds, char[] buffer, int maxlen)
{
	if (seconds < 0)
	{
		seconds = 0;
	}
	FormatEx(buffer, maxlen, "%d:%02d", seconds / 60, seconds % 60);
}

/** A random draw starts a side quest when the roll (0 to 99) is under the chance (0 to 100). */
stock bool SideQuest_ChanceHits(int chance, int roll)
{
	return roll < chance;
}

/** Percent (0 to 100) of `value` out of `most`. */
stock int SideQuest_Percent(float value, float most)
{
	if (most <= 0.0 || value <= 0.0)
	{
		return 0;
	}
	int percent = RoundToFloor(value * 100.0 / most);
	return percent > 100 ? 100 : percent;
}

/**
 * Is a side quest blocked here? `list` is comma-separated: an entry ending in
 * "_" is a map prefix ("dr_" blocks dr_*), any other entry is a part of the
 * game mode name (`mode`, "servertype|mode id"). Case does not matter.
 */
stock bool SideQuest_IsBlocked(const char[] list, const char[] mode, const char[] map)
{
	char parts[48][32];
	int count = ExplodeString(list, ",", parts, sizeof(parts), sizeof(parts[]));
	for (int i = 0; i < count; i++)
	{
		TrimString(parts[i]);
		int len = strlen(parts[i]);
		if (len == 0)
		{
			continue;
		}
		if (parts[i][len - 1] == '_')
		{
			if (StrContains(map, parts[i], false) == 0)
			{
				return true;
			}
		}
		else if (StrContains(mode, parts[i], false) != -1)
		{
			return true;
		}
	}
	return false;
}

/** The escort walks on only while an owner is near it and it is not at its goal. */
stock bool SideQuest_EscortMoves(int ownersNear, bool atGoal)
{
	return ownersNear > 0 && !atGoal;
}

/** A kind's own setting (seconds or XP) when above 0, else the global one. */
stock int SideQuest_KindSetting(int own, int global)
{
	return own > 0 ? own : global;
}

/** Extraction: every living human of the team stands in the zone at once (at least one lives). */
stock bool SideQuest_SquadExtracted(int inside, int alive)
{
	return alive > 0 && inside >= alive;
}

/** Hold the line: crossings allowed, `setting` when above 0, else 1 on MvM and 3 elsewhere. */
stock int SideQuest_LineAllowed(int setting, bool mvm)
{
	if (setting > 0)
	{
		return setting;
	}
	return mvm ? 1 : 3;
}

/**
 * Hold the line: did a move cross it from the enemy's side? `fromAcross` and
 * `toAcross` are the distances in front of the line (below 0 on the enemy's
 * side), `fromAlong` and `toAlong` the distances along it from its middle;
 * the line reaches `left` one way and `right` the other.
 */
stock bool SideQuest_LineCrossed(float fromAcross, float toAcross, float fromAlong, float toAlong, float left, float right)
{
	if (fromAcross >= 0.0 || toAcross < 0.0)
	{
		return false;
	}
	float along = fromAlong + (toAlong - fromAlong) * (fromAcross / (fromAcross - toAcross));
	return along <= left && along >= -right;
}

/** Hold the line: -1 when the allowed crossings are used up, 1 when the clock runs out first, else 0. */
stock int SideQuest_LineResult(int crossed, int allowed, bool timeUp)
{
	if (crossed >= allowed)
	{
		return -1;
	}
	return timeUp ? 1 : 0;
}

/** Crit window: kills needed, 3 and one more for every enemy past the first (robots and bots count), 1 to 20. */
stock int SideQuest_CritsKills(int enemies)
{
	return SideQuest_ScaledCount(3, 1, enemies, 20);
}

/** Crit window: the boost for `setting` (titan_sidequests_crits_cond: 1 crits, 2 mini-crits, 0 crits on MvM and mini-crits elsewhere). */
stock int SideQuest_CritsCond(int setting, bool mvm)
{
	if (setting == SQ_CRITS_FULL || setting == SQ_CRITS_MINI)
	{
		return setting;
	}
	return mvm ? SQ_CRITS_FULL : SQ_CRITS_MINI;
}

/** Boss bar (#1092): TF2's byte (0..255) for `health` of `most`, at least 1 while it stands, full when over its max. */
stock int SideQuest_BarByte(int health, int most)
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

/** Boss bar: the objective is at 25% or less and still standing (the low warning, once a quest). */
stock bool SideQuest_BarLow(int health, int most)
{
	return health > 0 && most > 0 && health * 4 <= most;
}

/**
 * Boss bar: may the side quest write it? Not while TF2's own boss (a Tank, a
 * MONOCULUS) is alive, nor while something else shows a value (`current`)
 * that is not the side quest's own last write (`written`).
 */
stock bool SideQuest_BarFree(int current, int written, bool valveBoss)
{
	return !valveBoss && (current == 0 || current == written);
}

/** No upgrades round (#1090): a purchase is credits going down at the upgrade station. Refunds and respecs raise them. */
stock bool SideQuest_IsPurchase(int creditsBefore, int creditsAfter)
{
	return creditsAfter < creditsBefore;
}

/** Kinds that need MvM's robots and waves (#1086, #1087, #1088, #1090, #1182, #1183): elsewhere they are not offered. */
stock bool SideQuest_MvMOnly(int kind)
{
	return kind == SQ_KIND_GIANT || kind == SQ_KIND_MONEY || kind == SQ_KIND_BUSTER || kind == SQ_KIND_NOUPGRADES
		|| kind == SQ_KIND_TANK || kind == SQ_KIND_SNIPER;
}

/**
 * How far (0 to 100 percent) a robot got on its way: `from` units from its
 * goal at the mark, `now` units now, done at `stop` units (the giant at the
 * hatch, the Sentry Buster at its sentry).
 */
stock int SideQuest_WayPercent(float from, float now, float stop)
{
	return SideQuest_Percent(from - now, from - stop);
}

/**
 * Money magnet (#1087): failed once a pack is lost; at the end (`over`: the
 * clock or the wave) won when at least `least` packs dropped. 1 won, -1
 * failed, 0 still running.
 */
stock int SideQuest_MoneyResult(int dropped, int lost, int least, bool over)
{
	if (lost > 0)
	{
		return -1;
	}
	if (!over)
	{
		return 0;
	}
	return dropped >= least ? 1 : -1;
}
