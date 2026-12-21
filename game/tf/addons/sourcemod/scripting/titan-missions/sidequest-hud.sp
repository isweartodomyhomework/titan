// titan-missions: what players see of a side quest (#865). The status line
// (objective health, the clock) is on everyone's screen while it runs, the
// side panel tracks it (#748), markers are TF2 annotations over the Civilian,
// the Engineers, the zone and the targets, and chat lines name the
// contributors with their styled names (#747).

#define SQ_HUD_OWNER "sidequests"
#define SQ_HUD_ORDER 11
#define SQ_ANNOTATION_ID 8650     // + 0..2 NPCs, + 3 zone, + 10.. targets
#define SQ_ANNOTATION_TARGETS 8

void SideQuestHud_OnMapStart()
{
	PrecacheSound(SQ_SOUND_START, true);
	PrecacheSound(SQ_SOUND_WIN, true);
	PrecacheSound(SQ_SOUND_FAIL, true);
}

/** "RED SIDE QUEST" in the team colour, for chat. */
static void SideQuestHud_Tag(char[] out, int maxlen)
{
	char color[16];
	char label[8];
	SideQuest_TeamColor(g_iSqTeam, color, sizeof(color));
	SideQuest_TeamLabel(g_iSqTeam, label, sizeof(label));
	FormatEx(out, maxlen, "%s%s SIDE QUEST\x01", color, label);
}

void SideQuestHud_Sound(const char[] sound)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (QL_IsHuman(client) && g_bMissions[client])
		{
			EmitSoundToClient(client, sound);
		}
	}
}

/** The start call-out: chat for everyone, the sound for players with mission announcements on. */
void SideQuestHud_Announce()
{
	char tag[48];
	char clock[16];
	SideQuestHud_Tag(tag, sizeof(tag));
	if (g_iSqKind == SQ_KIND_NOUPGRADES)
	{
		Titan_PrintPlainAll("%s: %s%s\x01. Lasts one wave. A refund or respec is fine.", tag, QL_COLOR_MYTHIC, g_sSqGoal);
		SideQuestHud_Sound(SQ_SOUND_START);
		return;
	}
	SideQuest_FormatClock(g_iSqSeconds, clock, sizeof(clock));
	Titan_PrintPlainAll("%s: %s%s\x01. %s on the clock. %s", tag, QL_COLOR_MYTHIC, g_sSqGoal, clock,
		g_iSqKind == SQ_KIND_CRITS ? "Go!" : "Follow the marker.");
	SideQuestHud_Sound(SQ_SOUND_START);
}

/**
 * The end line. Won: the contributors by styled name (the first two, then a
 * count). Failed: `why`.
 */
void SideQuestHud_AnnounceEnd(bool won, const char[] why, const int[] contributors, int count)
{
	char tag[48];
	SideQuestHud_Tag(tag, sizeof(tag));
	if (!won)
	{
		Titan_PrintPlainAll("%s failed: %s. No reward this time.", tag, why);
		SideQuestHud_Sound(SQ_SOUND_FAIL);
		return;
	}
	if (count == 0)
	{
		Titan_PrintPlainAll("%s complete: %s, but nobody on the team helped.", tag, g_sSqGoal);
		SideQuestHud_Sound(SQ_SOUND_WIN);
		return;
	}
	char first[TITAN_CHAT_NAME_BYTES];
	char second[TITAN_CHAT_NAME_BYTES];
	QL_FormatName(contributors[0], first, sizeof(first));
	if (count == 1)
	{
		Titan_PrintNamed(0, "%s complete! %s\x01 earns the reward.", tag, first);
	}
	else
	{
		QL_FormatName(contributors[1], second, sizeof(second));
		if (count == 2)
		{
			Titan_PrintNamed(0, "%s complete! %s\x01 and %s\x01 earn the reward.", tag, first, second);
		}
		else
		{
			Titan_PrintNamed(0, "%s complete! %s\x01, %s\x01 and %d more earn the reward.", tag, first, second, count - 2);
		}
	}
	SideQuestHud_Sound(SQ_SOUND_WIN);
}

/** The private reward line from the `sidequests.rewarded` notice. */
void SideQuestHud_Rewarded(int client, JSONObject data)
{
	if (!QL_IsHuman(client) || data == null)
	{
		return;
	}
	char xp[16];
	QL_Number(data.GetInt("xp"), xp, sizeof(xp));
	Titan_PrintPlain(client, "You earned %s%s XP\x01 from the side quest.", QL_COLOR_MYTHIC, xp);
}

/**
 * Every tick: the status line on screen for everyone with mission progress
 * on, and the side panel block for everyone with mission stats on.
 */
void SideQuestHud_Tick(const char[] status)
{
	char clock[16];
	char label[8];
	char line[256];
	char block[200];
	if (g_iSqKind == SQ_KIND_NOUPGRADES)
	{
		strcopy(clock, sizeof(clock), "ONE WAVE"); // not on a clock
	}
	else
	{
		SideQuest_FormatClock(SideQuest_Left(), clock, sizeof(clock));
	}
	SideQuest_TeamLabel(g_iSqTeam, label, sizeof(label));
	FormatEx(line, sizeof(line), "%s SIDE QUEST: %s  %s\n%s", label, g_sSqKindTitles[g_iSqKind], clock, status);
	FormatEx(block, sizeof(block), "Side Quest (%s)\n%s\n%s\n%s\n \n", label, g_sSqKindTitles[g_iSqKind], clock, status);
	int color[4] = { 140, 190, 255, 255 };
	if (g_iSqTeam == view_as<int>(TFTeam_Red))
	{
		color[0] = 255;
		color[1] = 110;
		color[2] = 110;
	}
	SetHudTextParamsEx(-1.0, 0.14, SQ_TICK + 0.25, color, { 0, 0, 0, 0 }, 0, 0.0, 0.0, 0.0);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client))
		{
			continue;
		}
		if (g_bProgress[client])
		{
			ShowSyncHudText(client, g_hSqHud, "%s", line);
		}
		if (g_bHud)
		{
			if (g_bStats[client])
			{
				TitanHud_SetPanelLine(client, SQ_HUD_OWNER, SQ_HUD_ORDER, block);
			}
			else
			{
				TitanHud_ClearPanel(client, SQ_HUD_OWNER);
			}
		}
	}
}

void SideQuestHud_Clear()
{
	SideQuestBar_Clear();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client))
		{
			continue;
		}
		ClearSyncHud(client, g_hSqHud);
		if (g_bHud)
		{
			TitanHud_ClearPanel(client, SQ_HUD_OWNER);
		}
	}
	for (int id = 0; id < 10 + SQ_ANNOTATION_TARGETS; id++)
	{
		SideQuestHud_Hide(SQ_ANNOTATION_ID + id);
	}
}

/** A marker for everyone over `follow` (an entity), or at `pos` when `follow` is 0. */
void SideQuestHud_Mark(int id, int follow, const float pos[3], const char[] text)
{
	Event event = CreateEvent("show_annotation");
	if (event == null)
	{
		return;
	}
	event.SetFloat("worldPosX", pos[0]);
	event.SetFloat("worldPosY", pos[1]);
	event.SetFloat("worldPosZ", pos[2] + 72.0);
	event.SetInt("id", id);
	event.SetInt("follow_entindex", follow);
	event.SetFloat("lifetime", 2.6);
	event.SetString("text", text);
	event.SetInt("visibilityBitfield", -1);
	event.SetBool("show_distance", true);
	event.SetBool("show_effect", false);
	event.SetString("play_sound", "misc/null.wav");
	event.Fire();
}

void SideQuestHud_Hide(int id)
{
	Event event = CreateEvent("hide_annotation");
	if (event == null)
	{
		return;
	}
	event.SetInt("id", id);
	event.Fire();
}
