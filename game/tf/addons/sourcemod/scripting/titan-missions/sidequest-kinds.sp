// titan-missions: the side quest kinds (#865, #1084, #1085, #1089, #1090), from Renown's
// sidequest_*.inc: setup, one tick and the status line of each.
//   escort   walk the Civilian to the marker on the enemy side
//   protect  keep the friendly Engineers alive until the clock runs out
//   defend   keep the enemy off the spot until the clock runs out
//   destroy  kill enough of the enemy team's most played class
//   capture  hold the zone alone for SQ_CAPTURE_HOLD seconds
//   extract  every living teammate in the extraction point at once
//   line     let fewer enemies than allowed walk over the marked line
//   crits    kill enough enemies inside a crit window (sidequest-crits.sp)
//   noupgrades  win the next MvM wave without buying (sidequest-noupgrades.sp)
// A tick returns 1 (won), -1 (failed, `why` says why) or 0 (still running).

/** Free player slots for `count` more fake clients (one is kept for a joining human). */
static bool SideQuestKinds_HasSlots(int count)
{
	return GetClientCount(false) + count < MaxClients;
}

static int SideQuestKinds_Health(int base, int perHuman, int most)
{
	int health = base + perHuman * SideQuest_CountTeam(g_iSqTeam);
	return health > most ? most : health;
}

/** Which kinds could start now (one bit a kind), before looking for spots. */
int SideQuestKinds_Feasible()
{
	int bits = (1 << SQ_KIND_DEFEND) | (1 << SQ_KIND_CAPTURE) | (1 << SQ_KIND_EXTRACT);
	if (g_bSqCivilianReady && SideQuestKinds_HasSlots(1))
	{
		bits |= 1 << SQ_KIND_ESCORT;
	}
	if (SideQuestKinds_HasSlots(SQ_MAX_NPCS))
	{
		bits |= 1 << SQ_KIND_PROTECT;
	}
	if (SideQuestKinds_TargetClass() != 0)
	{
		bits |= (1 << SQ_KIND_DESTROY) | (1 << SQ_KIND_LINE) | (1 << SQ_KIND_CRITS);
	}
	if (SideQuestNoUpgrades_CanStart())
	{
		bits |= 1 << SQ_KIND_NOUPGRADES;
	}
	return bits;
}

/** The enemy team's most played class (robots and bots count), 0 without enemies. */
int SideQuestKinds_TargetClass()
{
	int counts[10];
	int enemy = SideQuest_Enemy(g_iSqTeam);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !g_bSqBot[client] && GetClientTeam(client) == enemy)
		{
			int cls = view_as<int>(TF2_GetPlayerClass(client));
			if (cls > 0 && cls < 10)
			{
				counts[cls]++;
			}
		}
	}
	return SideQuest_MostCommonClass(counts);
}

/** Sets up `g_iSqKind` for `g_iSqTeam`. False (and `why`) when this map or server cannot host it now. */
bool SideQuestKinds_Setup(char[] why, int maxlen)
{
	float spot[3];
	g_flSqProgress = 0.0;
	switch (g_iSqKind)
	{
		case SQ_KIND_ESCORT:
		{
			if (!g_bSqCivilianReady)
			{
				strcopy(why, maxlen, "no Civilian model on this server (titan_sidequests_civilian_model)");
				return false;
			}
			if (!SideQuestKinds_HasSlots(1))
			{
				strcopy(why, maxlen, "the server is full");
				return false;
			}
			float goal[3];
			if (!SideQuestZone_FindRoute(spot, goal, 1200.0) || !SideQuestEscort_BuildPath(spot, goal))
			{
				strcopy(why, maxlen, "no walkable route on this map's nav mesh");
				return false;
			}
			SideQuestZone_Set(goal);
			if (SideQuestNpc_Spawn("Civilian", spot, SideQuestKinds_Health(300, 75, 1500), true) == -1)
			{
				strcopy(why, maxlen, "the Civilian could not join");
				return false;
			}
			g_flSqGoal = g_flSqPathLength;
			strcopy(g_sSqGoal, sizeof(g_sSqGoal), "Walk the Civilian to the marker and keep it alive");
		}
		case SQ_KIND_PROTECT:
		{
			int count = SideQuest_CountPlaying() >= 12 ? 3 : 2;
			if (!SideQuestKinds_HasSlots(count))
			{
				strcopy(why, maxlen, "the server is full");
				return false;
			}
			if (!SideQuestZone_Find(spot, 1))
			{
				strcopy(why, maxlen, "no free spot on this map");
				return false;
			}
			SideQuestZone_Set(spot);
			int health = SideQuestKinds_Health(400, 50, 1200);
			for (int i = 0; i < count; i++)
			{
				float at[3];
				at[0] = spot[0] + (i == 1 ? 56.0 : (i == 2 ? -56.0 : 0.0));
				at[1] = spot[1] + (i == 0 ? 56.0 : -40.0);
				at[2] = spot[2] + 8.0;
				if (SideQuestNpc_Spawn(g_sSqNpcNames[i], at, health, false) == -1)
				{
					strcopy(why, maxlen, "the Engineers could not join");
					return false;
				}
			}
			g_flSqGoal = float(count);
			FormatEx(g_sSqGoal, sizeof(g_sSqGoal), "Keep all %d Engineers alive until the clock runs out", count);
		}
		case SQ_KIND_DEFEND, SQ_KIND_CAPTURE:
		{
			if (!SideQuestZone_Find(spot, 0))
			{
				strcopy(why, maxlen, "no free spot on this map");
				return false;
			}
			SideQuestZone_Set(spot);
			if (g_iSqKind == SQ_KIND_DEFEND)
			{
				g_flSqGoal = 100.0;
				g_flSqProgress = 100.0;
				strcopy(g_sSqGoal, sizeof(g_sSqGoal), "Keep the enemy off the marked spot until the clock runs out");
			}
			else
			{
				g_flSqGoal = SQ_CAPTURE_HOLD;
				FormatEx(g_sSqGoal, sizeof(g_sSqGoal), "Hold the marked zone alone for %d seconds", RoundToFloor(SQ_CAPTURE_HOLD));
			}
		}
		case SQ_KIND_EXTRACT:
		{
			if (!SideQuestExtract_FindTrip(spot))
			{
				strcopy(why, maxlen, "no free spot on this map");
				return false;
			}
			SideQuestZone_Set(spot);
			strcopy(g_sSqGoal, sizeof(g_sSqGoal), "Get every living teammate into the extraction point at once");
		}
		case SQ_KIND_LINE:
		{
			if (SideQuestKinds_TargetClass() == 0)
			{
				strcopy(why, maxlen, "the enemy team is empty");
				return false;
			}
			if (!SideQuestLine_Setup())
			{
				strcopy(why, maxlen, "no route for a line on this map's nav mesh");
				return false;
			}
			g_flSqGoal = float(g_iSqLineAllowed);
			char who[16];
			strcopy(who, sizeof(who), QL_IsMvM() ? "robot" : "enemy");
			if (g_iSqLineAllowed == 1)
			{
				FormatEx(g_sSqGoal, sizeof(g_sSqGoal), "Let no %s past the marked line", who);
			}
			else
			{
				FormatEx(g_sSqGoal, sizeof(g_sSqGoal), "Let fewer than %d %s crossings past the marked line", g_iSqLineAllowed, who);
			}
		}
		case SQ_KIND_CRITS:
		{
			return SideQuestCrits_Setup(why, maxlen);
		}
		case SQ_KIND_NOUPGRADES:
		{
			return SideQuestNoUpgrades_Setup(why, maxlen);
		}
		case SQ_KIND_DESTROY:
		{
			g_iSqTargetClass = SideQuestKinds_TargetClass();
			if (g_iSqTargetClass == 0)
			{
				strcopy(why, maxlen, "the enemy team is empty");
				return false;
			}
			int count = SideQuest_ScaledCount(4, 1, SideQuest_CountTeam(g_iSqTeam), 20);
			g_flSqGoal = float(count);
			FormatEx(g_sSqGoal, sizeof(g_sSqGoal), "Destroy %d enemy %s", count, count == 1 ? g_sSqClassNames[g_iSqTargetClass] : g_sSqClassPlurals[g_iSqTargetClass]);
		}
	}
	return true;
}

/** One tick of the running kind. `status` gets the HUD's second line. */
int SideQuestKinds_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	int owners;
	int enemies;
	switch (g_iSqKind)
	{
		case SQ_KIND_ESCORT:
		{
			if (!SideQuestNpc_Standing(0))
			{
				strcopy(why, whyLen, "the Civilian went down");
				return -1;
			}
			int civilian = SideQuestNpc_Get(0);
			SideQuestNpc_MarkNear(0, SQ_NEAR);
			int follow = SideQuestNpc_MarkNear(0, SQ_ESCORT_FOLLOW);
			bool atGoal = SideQuestEscort_Tick(civilian, follow, g_flSqProgress);
			FormatEx(status, maxlen, "Civilian %d/%d HP, %d%% of the way%s", SideQuestNpc_Health(0), SideQuestNpc_Most(0),
				SideQuest_Percent(g_flSqProgress, g_flSqGoal), follow > 0 ? "" : " (waiting for you)");
			SideQuestZone_Ring(false);
			if (atGoal)
			{
				return 1;
			}
		}
		case SQ_KIND_PROTECT:
		{
			int fallen;
			int standing = SideQuestNpc_CountStanding(fallen);
			if (fallen != -1)
			{
				strcopy(why, whyLen, "an Engineer went down");
				return -1;
			}
			int lowest = 0;
			for (int slot = 0; slot < g_iSqNpcCount; slot++)
			{
				SideQuestNpc_MarkNear(slot, SQ_NEAR);
				int health = SideQuestNpc_Health(slot);
				lowest = lowest == 0 || health < lowest ? health : lowest;
			}
			FormatEx(status, maxlen, "Engineers %d/%d, lowest %d/%d HP", standing, g_iSqNpcCount, lowest, SideQuestNpc_Most(0));
			if (timeUp)
			{
				return 1;
			}
		}
		case SQ_KIND_DEFEND:
		{
			SideQuestZone_Count(owners, enemies);
			g_flSqProgress = SideQuest_DefendStep(g_flSqProgress, owners, enemies, SQ_DEFEND_DRAIN, SQ_DEFEND_IDLE_DRAIN, SQ_TICK);
			SideQuestZone_Ring(enemies > 0);
			FormatEx(status, maxlen, "Spot %d%%%s", RoundToCeil(g_flSqProgress), owners == 0 && enemies > 0 ? ", under attack" : "");
			if (g_flSqProgress <= 0.0)
			{
				strcopy(why, whyLen, "the enemy took the spot");
				return -1;
			}
			if (timeUp)
			{
				return 1;
			}
		}
		case SQ_KIND_CAPTURE:
		{
			SideQuestZone_Count(owners, enemies);
			g_flSqProgress = SideQuest_CaptureStep(g_flSqProgress, owners, enemies, SQ_TICK);
			SideQuestZone_Ring(owners > 0 && enemies > 0);
			FormatEx(status, maxlen, "Held %d/%d s%s", RoundToFloor(g_flSqProgress), RoundToFloor(g_flSqGoal),
				owners > 0 && enemies > 0 ? ", contested" : "");
			if (g_flSqProgress >= g_flSqGoal)
			{
				return 1;
			}
		}
		case SQ_KIND_DESTROY:
		{
			FormatEx(status, maxlen, "%d/%d %s destroyed", RoundToFloor(g_flSqProgress), RoundToFloor(g_flSqGoal), g_sSqClassPlurals[g_iSqTargetClass]);
			if (g_flSqProgress >= g_flSqGoal)
			{
				return 1;
			}
		}
		case SQ_KIND_EXTRACT:
		{
			int inside;
			int alive;
			SideQuestExtract_Count(inside, alive);
			SideQuestZone_Ring(false);
			g_flSqProgress = float(inside);
			g_flSqGoal = float(alive);
			FormatEx(status, maxlen, "%d/%d at the extraction point", inside, alive);
			if (SideQuest_SquadExtracted(inside, alive))
			{
				return 1;
			}
		}
		case SQ_KIND_LINE:
		{
			SideQuestLine_Tick();
			g_flSqProgress = float(g_iSqLineCrossed);
			if (g_iSqLineCrossed == 0)
			{
				FormatEx(status, maxlen, "Line held, 0/%d crossed", g_iSqLineAllowed);
			}
			else
			{
				FormatEx(status, maxlen, "%d/%d crossed", g_iSqLineCrossed, g_iSqLineAllowed);
			}
			int result = SideQuest_LineResult(g_iSqLineCrossed, g_iSqLineAllowed, timeUp);
			if (result < 0)
			{
				strcopy(why, whyLen, QL_IsMvM() ? "the robots got past the line" : "the enemy got past the line");
			}
			if (result != 0)
			{
				return result;
			}
		}
		case SQ_KIND_CRITS:
		{
			return SideQuestCrits_Tick(timeUp, status, maxlen, why, whyLen);
		}
		case SQ_KIND_NOUPGRADES:
		{
			return SideQuestNoUpgrades_Tick(timeUp, status, maxlen, why, whyLen);
		}
	}
	if (timeUp)
	{
		strcopy(why, whyLen, "the clock ran out");
		return -1;
	}
	return 0;
}

/** Markers, refreshed every 2 s (an annotation fades on its own). */
void SideQuestKinds_Markers()
{
	char text[48];
	float none[3];
	switch (g_iSqKind)
	{
		case SQ_KIND_ESCORT:
		{
			FormatEx(text, sizeof(text), "Civilian: %d HP", SideQuestNpc_Health(0));
			SideQuestHud_Mark(SQ_ANNOTATION_ID, SideQuestNpc_Get(0), none, text);
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, 0, g_flSqZone, "Civilian's goal");
		}
		case SQ_KIND_PROTECT:
		{
			for (int slot = 0; slot < g_iSqNpcCount; slot++)
			{
				int bot = SideQuestNpc_Get(slot);
				if (bot > 0)
				{
					FormatEx(text, sizeof(text), "Protect: %d HP", SideQuestNpc_Health(slot));
					SideQuestHud_Mark(SQ_ANNOTATION_ID + slot, bot, none, text);
				}
			}
		}
		case SQ_KIND_DEFEND:
		{
			FormatEx(text, sizeof(text), "Defend: %d%%", RoundToCeil(g_flSqProgress));
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, 0, g_flSqZone, text);
		}
		case SQ_KIND_CAPTURE:
		{
			FormatEx(text, sizeof(text), "Capture: %d/%d s", RoundToFloor(g_flSqProgress), RoundToFloor(g_flSqGoal));
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, 0, g_flSqZone, text);
		}
		case SQ_KIND_EXTRACT:
		{
			FormatEx(text, sizeof(text), "Extraction: %d/%d here", RoundToFloor(g_flSqProgress), RoundToFloor(g_flSqGoal));
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, 0, g_flSqZone, text);
		}
		case SQ_KIND_LINE:
		{
			FormatEx(text, sizeof(text), "Hold the line: %d/%d crossed", g_iSqLineCrossed, g_iSqLineAllowed);
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, 0, g_flSqZone, text);
		}
		case SQ_KIND_DESTROY, SQ_KIND_CRITS:
		{
			int enemy = SideQuest_Enemy(g_iSqTeam);
			int marked = 0;
			for (int client = 1; client <= MaxClients && marked < SQ_ANNOTATION_TARGETS; client++)
			{
				if (IsClientInGame(client) && IsPlayerAlive(client) && GetClientTeam(client) == enemy
					&& (g_iSqKind == SQ_KIND_CRITS || view_as<int>(TF2_GetPlayerClass(client)) == g_iSqTargetClass))
				{
					SideQuestHud_Mark(SQ_ANNOTATION_ID + 10 + marked, client, none, "Target");
					marked++;
				}
			}
		}
	}
}

/** player_death while "destroy" or "crits" runs: a kill by the owner team of the target class (crits: any enemy) counts. */
void SideQuestKinds_OnDeath(int victim, int attacker, int assister, int deathFlags)
{
	if ((g_iSqKind != SQ_KIND_DESTROY && g_iSqKind != SQ_KIND_CRITS) || (deathFlags & 32) != 0 || victim <= 0 || victim > MaxClients || !IsClientInGame(victim))
	{
		return;
	}
	if (GetClientTeam(victim) != SideQuest_Enemy(g_iSqTeam) || g_bSqBot[victim]
		|| (g_iSqKind == SQ_KIND_DESTROY && view_as<int>(TF2_GetPlayerClass(victim)) != g_iSqTargetClass))
	{
		return;
	}
	bool counted = false;
	if (attacker > 0 && attacker <= MaxClients && attacker != victim && IsClientInGame(attacker) && GetClientTeam(attacker) == g_iSqTeam && !g_bSqBot[attacker])
	{
		g_bSqContributor[attacker] = true;
		counted = true;
	}
	if (assister > 0 && assister <= MaxClients && IsClientInGame(assister) && GetClientTeam(assister) == g_iSqTeam && !g_bSqBot[assister])
	{
		g_bSqContributor[assister] = true;
		counted = true;
	}
	if (counted && g_flSqProgress < g_flSqGoal)
	{
		g_flSqProgress += 1.0;
	}
}
