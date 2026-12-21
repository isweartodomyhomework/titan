// titan-missions: revive the Medic (#1184, Renown's second batch, item 5).
// A friendly Medic (an NPC of sidequest-npc.sp, like the protect Engineers,
// TF2's own Medic model) goes down on the owner team's side and lies there
// with a revive marker of titan-revives (#901): any class of the owner team
// heals it by standing on it, and TF2 brings the Medic back when it fills.
// Then the team keeps the Medic alive for SQ_MEDIC_HOLD seconds.
//   won     the Medic stands when the hold clock runs out
//   failed  the clock (titan_sidequests_medic_seconds) runs out before the
//           revive, or the Medic falls after it
// While down, the Medic's desired class is none, so respawn waves skip it
// (TF2's ForceRespawn returns for an undefined class). It is set back to
// Medic once a teammate stands on the marker, which TF2's revive needs. A
// respawn wave after that counts as the revive: the Medic is put back on
// its spot. Needs titan-revives loaded and on for this map; MvM and PvP.

#define SQ_MEDIC_SLOT 0
#define SQ_MEDIC_HOLD 45.0        // seconds to keep the revived Medic alive
#define SQ_MEDIC_MARKER_DELAY 1.0 // after the fall: TF2's own MvM marker comes first
#define SQ_MEDIC_ON_SPOT 200.0    // revived farther away than this: a respawn wave, back to the spot

static bool s_bSqMedicUp;          // revived
static bool s_bSqMedicMayRise;     // desired class back to Medic
static int s_iSqMedicMarker = INVALID_ENT_REFERENCE;
static int s_iSqMedicFill;         // marker percent
static float s_flSqMedicDownAt;    // engine time of the fall
static float s_flSqMedicSpot[3];
static ConVar s_cvSqReviveRadius;  // titan_revive_radius of titan-revives

void SideQuestMedic_Init()
{
	g_cvSqKindSeconds[SQ_KIND_MEDIC] = CreateConVar("titan_sidequests_medic_seconds", "90", "Seconds to revive the Medic in the revive the Medic side quest; the 45 s hold after the revive comes on top (0: titan_sidequests_seconds).", _, true, 0.0, true, 1800.0);
	g_cvSqKindXp[SQ_KIND_MEDIC] = CreateConVar("titan_sidequests_medic_xp", "0", "Base XP a contributor gets for a won revive the Medic side quest (0: titan_sidequests_xp).", _, true, 0.0, true, 2000.0);
}

/** titan-revives is loaded and its markers run on this map. */
static bool SideQuestMedic_RevivesOn()
{
	return GetFeatureStatus(FeatureType_Native, "TitanRevives_AddMarker") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanRevives_IsActive") == FeatureStatus_Available
		&& TitanRevives_IsActive();
}

/** Revive the Medic could start now: revive markers run here and a player slot is free. */
bool SideQuestMedic_CanStart()
{
	return SideQuestMedic_RevivesOn() && g_iSqNpcCount < SQ_MAX_NPCS && GetClientCount(false) + 1 < MaxClients;
}

/** `spot` raised by `up` units into `out`. */
static void SideQuestMedic_SpotAbove(const float spot[3], float up, float out[3])
{
	out[0] = spot[0];
	out[1] = spot[1];
	out[2] = spot[2] + up;
}

/** The Medic, 0 when it left. */
static int SideQuestMedic_Get()
{
	int medic = SideQuestNpc_Get(SQ_MEDIC_SLOT);
	return medic > 0 && IsClientInGame(medic) && GetClientTeam(medic) == g_iSqTeam ? medic : 0;
}

/** May respawn waves and TF2's revive bring the Medic back (its desired class)? */
static void SideQuestMedic_AllowRespawn(int medic, bool allow)
{
	if (HasEntProp(medic, Prop_Send, "m_iDesiredPlayerClass"))
	{
		SetEntProp(medic, Prop_Send, "m_iDesiredPlayerClass", allow ? view_as<int>(TFClass_Medic) : 0);
	}
}

bool SideQuestMedic_Setup(char[] why, int maxlen)
{
	SideQuestMedic_End();
	if (!SideQuestMedic_RevivesOn())
	{
		strcopy(why, maxlen, "revive markers are off here (titan-revives, titan_revive_enabled)");
		return false;
	}
	if (g_iSqNpcCount >= SQ_MAX_NPCS || GetClientCount(false) + 1 >= MaxClients)
	{
		strcopy(why, maxlen, "the server is full");
		return false;
	}
	float spot[3];
	if (!SideQuestZone_Find(spot, 1))
	{
		strcopy(why, maxlen, "no free spot on this map");
		return false;
	}
	SideQuestZone_Set(spot);
	SideQuestMedic_SpotAbove(spot, 0.0, s_flSqMedicSpot);
	int health = 400 + 50 * SideQuest_CountTeam(g_iSqTeam);
	float at[3];
	SideQuestMedic_SpotAbove(spot, 8.0, at);
	if (SideQuestNpc_Spawn("Medic", at, health > 1200 ? 1200 : health, false, TFClass_Medic) != SQ_MEDIC_SLOT)
	{
		strcopy(why, maxlen, "the Medic could not join");
		return false;
	}
	int medic = SideQuestMedic_Get();
	if (medic == 0 || !IsPlayerAlive(medic))
	{
		strcopy(why, maxlen, "the Medic could not join");
		return false;
	}
	// Any spawn protection goes first (the NPC module may give one), then the fall.
	TF2_RemoveCondition(medic, TFCond_UberchargedCanteen);
	TF2_RemoveCondition(medic, TFCond_Ubercharged);
	SideQuestMedic_AllowRespawn(medic, false);
	ForcePlayerSuicide(medic);
	if (IsPlayerAlive(medic))
	{
		strcopy(why, maxlen, "the Medic could not go down");
		return false;
	}
	s_flSqMedicDownAt = GetGameTime();
	s_cvSqReviveRadius = FindConVar("titan_revive_radius");
	g_flSqGoal = SQ_MEDIC_HOLD;
	g_flSqProgress = 0.0;
	FormatEx(g_sSqGoal, SQ_GOAL_LEN, "Revive the downed Medic, then keep it alive for %d seconds", RoundToFloor(SQ_MEDIC_HOLD));
	return true;
}

/** Owner team humans within the revive radius of the marker; each becomes a contributor. */
static int SideQuestMedic_Helpers(int marker)
{
	float at[3];
	GetEntPropVector(marker, Prop_Send, "m_vecOrigin", at);
	float radius = s_cvSqReviveRadius != null ? s_cvSqReviveRadius.FloatValue : 96.0;
	int near = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!SideQuest_IsLiving(client, g_iSqTeam))
		{
			continue;
		}
		float pos[3];
		GetClientAbsOrigin(client, pos);
		if (GetVectorDistance(pos, at) <= radius + 32.0)
		{
			g_bSqContributor[client] = true;
			near++;
		}
	}
	return near;
}

/** Down: the marker (asked for again when it went), its fill, and when the Medic may rise. */
static void SideQuestMedic_Down(int medic)
{
	int marker = EntRefToEntIndex(s_iSqMedicMarker);
	if (marker == INVALID_ENT_REFERENCE)
	{
		s_iSqMedicMarker = INVALID_ENT_REFERENCE;
		s_iSqMedicFill = 0;
		if (GetGameTime() - s_flSqMedicDownAt < SQ_MEDIC_MARKER_DELAY || !SideQuestMedic_RevivesOn())
		{
			return;
		}
		float at[3];
		SideQuestMedic_SpotAbove(s_flSqMedicSpot, 8.0, at);
		marker = TitanRevives_AddMarker(medic, at, 0);
		if (marker <= MaxClients || !IsValidEntity(marker))
		{
			return; // asked again next tick
		}
		s_iSqMedicMarker = EntIndexToEntRef(marker);
	}
	int health = GetEntProp(marker, Prop_Data, "m_iHealth");
	int most = GetEntProp(marker, Prop_Data, "m_iMaxHealth");
	s_iSqMedicFill = SideQuest_Percent(float(health), float(most));
	int near = SideQuestMedic_Helpers(marker);
	if (!s_bSqMedicMayRise && SideQuest_MedicMayRise(health, near))
	{
		s_bSqMedicMayRise = true;
		SideQuestMedic_AllowRespawn(medic, true);
	}
}

/** Back up (TF2's revive or a respawn wave): on the spot, full health, the hold clock starts. */
static void SideQuestMedic_Up(int medic)
{
	s_bSqMedicUp = true;
	g_bSqNpcDown[SQ_MEDIC_SLOT] = false; // the planned fall; a death from now on stays a death
	s_iSqMedicFill = 100;
	s_iSqMedicMarker = INVALID_ENT_REFERENCE; // TF2 or titan-revives removes it
	float pos[3];
	GetClientAbsOrigin(medic, pos);
	if (GetVectorDistance(pos, s_flSqMedicSpot) > SQ_MEDIC_ON_SPOT)
	{
		float at[3];
		float zero[3];
		SideQuestMedic_SpotAbove(s_flSqMedicSpot, 8.0, at);
		TeleportEntity(medic, at, NULL_VECTOR, zero);
	}
	SideQuestNpc_Refill(SQ_MEDIC_SLOT);
	if (HasEntProp(medic, Prop_Send, "m_bGlowEnabled"))
	{
		SetEntProp(medic, Prop_Send, "m_bGlowEnabled", 1);
	}
	g_flSqEndsAt = GetGameTime() + SQ_MEDIC_HOLD;
	g_flSqProgress = 0.0;
	char color[16];
	char label[8];
	SideQuest_TeamColor(g_iSqTeam, color, sizeof(color));
	SideQuest_TeamLabel(g_iSqTeam, label, sizeof(label));
	Titan_PrintPlainAll("%s%s SIDE QUEST\x01: the Medic is back up. Keep it alive for %d seconds.", color, label, RoundToFloor(SQ_MEDIC_HOLD));
	LogMessage("Side quest medic: the Medic is up, %d s hold", RoundToFloor(SQ_MEDIC_HOLD));
}

int SideQuestMedic_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	int medic = SideQuestMedic_Get();
	if (medic == 0)
	{
		strcopy(why, whyLen, "the Medic left");
		return -1;
	}
	// Once up, a death counts even when the server respawns the Medic at once.
	bool alive = s_bSqMedicUp ? SideQuestNpc_Standing(SQ_MEDIC_SLOT) : IsPlayerAlive(medic);
	if (!s_bSqMedicUp && alive)
	{
		SideQuestMedic_Up(medic);
		timeUp = false; // the hold clock starts now
	}
	if (!s_bSqMedicUp)
	{
		SideQuestMedic_Down(medic);
		FormatEx(status, maxlen, "Revive %d%%", s_iSqMedicFill);
	}
	else if (alive)
	{
		char clock[16];
		SideQuest_FormatClock(SideQuest_Left(), clock, sizeof(clock));
		FormatEx(status, maxlen, "Keep the Medic alive %s", clock);
		SideQuestNpc_MarkNear(SQ_MEDIC_SLOT, SQ_NEAR);
		g_flSqProgress = SQ_MEDIC_HOLD - float(SideQuest_Left());
	}
	int result = SideQuest_MedicResult(s_bSqMedicUp, alive, timeUp);
	if (result < 0)
	{
		strcopy(why, whyLen, s_bSqMedicUp ? "the Medic went down again" : "the Medic was not revived in time");
	}
	return result;
}

void SideQuestMedic_Markers()
{
	char text[48];
	float none[3];
	int medic = SideQuestMedic_Get();
	if (medic == 0)
	{
		return;
	}
	if (!s_bSqMedicUp)
	{
		int marker = EntRefToEntIndex(s_iSqMedicMarker);
		FormatEx(text, sizeof(text), "Revive the Medic: %d%%", s_iSqMedicFill);
		if (marker != INVALID_ENT_REFERENCE)
		{
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, marker, none, text);
		}
		else
		{
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 3, 0, s_flSqMedicSpot, text);
		}
		return;
	}
	SideQuestHud_Hide(SQ_ANNOTATION_ID + 3);
	if (IsPlayerAlive(medic))
	{
		FormatEx(text, sizeof(text), "Medic: %d HP", GetClientHealth(medic));
		SideQuestHud_Mark(SQ_ANNOTATION_ID + SQ_MEDIC_SLOT, medic, none, text);
	}
}

/** The boss bar: the Medic's health once it is up; nothing while it is down. */
bool SideQuestMedic_BarHealth(int &health, int &most, char[] name, int maxlen)
{
	int medic = SideQuestMedic_Get();
	if (!s_bSqMedicUp || medic == 0 || !IsPlayerAlive(medic))
	{
		return false;
	}
	health = GetClientHealth(medic);
	most = SideQuestNpc_Most(SQ_MEDIC_SLOT);
	strcopy(name, maxlen, "The Medic");
	return true;
}

/**
 * The quest ended (or did not start): state back. The Medic is kicked with
 * the other NPCs (SideQuestNpc_RemoveAll); titan-revives drops its marker
 * when it leaves (OnClientDisconnect).
 */
void SideQuestMedic_End()
{
	s_bSqMedicUp = false;
	s_bSqMedicMayRise = false;
	s_iSqMedicMarker = INVALID_ENT_REFERENCE;
	s_iSqMedicFill = 0;
	s_flSqMedicDownAt = 0.0;
}
