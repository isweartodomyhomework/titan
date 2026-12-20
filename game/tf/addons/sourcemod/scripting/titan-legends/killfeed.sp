// titan-legends: each legend's own kill feed (#864). Server side only: no
// file to download, only kill icons that ship with TF2, no name change, no
// team or netprop change. The table (text and icon per legend, by roster
// power): killfeed-pure.sp.
// - A kill by the legend: its stock icon, and its text as the assister slot
//   of the line ("Legend V · Leeroy + Hunter's Mark", TF2's own
//   `assister_fallback`, the text shown when `assister` is -1).
// - A kill on the legend: the skull in its red crit frame, marked as a giant
//   (TF_DEATHFLAG_MINIBOSS); a real assister stays.
// Only what players see changes: the game's own event goes on unchanged to
// every plugin and to the scores, with its broadcast turned off, and a copy
// with the legend's text and icon goes to each human. The legend's kills are
// also told in chat, a batch per 0.5 s (a nuke kills many at once).
// `titan_legends_killfeed`: 0 off, 1 kill feed only, 2 kill feed and chat.
// Hooked after Signature_Init, so a skill's world hit already credits the legend.
// Several legends out at once (#1080): each has its own text, icon and chat batch.

#include "killfeed-pure.sp"

#define KILLFEED_BATCH_SECONDS 0.5
/** A batch older than this is over (its timer went with the map). */
#define KILLFEED_BATCH_STALE   2.0

/* Fields of player_death (TF2 modevents.res) copied to what players see. */
static const char s_sKillFeedInts[][] =
{
	"userid", "victim_entindex", "inflictor_entindex", "attacker", "weaponid", "damagebits", "customkill",
	"assister", "stun_flags", "death_flags", "silent_kill", "playerpenetratecount", "kill_streak_total",
	"kill_streak_wep", "kill_streak_assist", "kill_streak_victim", "ducks_streaked", "duck_streak_total",
	"duck_streak_assist", "duck_streak_victim", "rocket_jump", "weapon_def_index", "crit_type"
};
static const char s_sKillFeedStrings[][] = { "weapon", "weapon_logclassname", "assister_fallback" };

static ConVar s_cvKillFeed;
/* The chat line of each legend's kills of one batch (by its slot). */
static int s_iKillFeedKills[MAX_LEGENDS_ACTIVE];
static float s_fKillFeedAt[MAX_LEGENDS_ACTIVE];
static char s_sKillFeedFirst[MAX_LEGENDS_ACTIVE][TITAN_CHAT_NAME_BYTES];
static char s_sKillFeedTitle[MAX_LEGENDS_ACTIVE][128];
static char s_sKillFeedColor[MAX_LEGENDS_ACTIVE][8];
static char s_sKillFeedText[MAX_LEGENDS_ACTIVE][KILLFEED_TEXT_BYTES];

void KillFeed_Init()
{
	s_cvKillFeed = CreateConVar("titan_legends_killfeed", "2",
		"Legend kill feed (#864): 0 off, 1 its own text and icon in the kill feed, 2 also a chat line of its kills",
		_, true, 0.0, true, 2.0);
	HookEvent("player_death", KillFeed_OnPlayerDeathPre, EventHookMode_Pre);
}

public Action KillFeed_OnPlayerDeathPre(Event event, const char[] name, bool dontBroadcast)
{
	if (Legends_ActiveCount() == 0 || dontBroadcast || s_cvKillFeed.IntValue == 0)
	{
		return Plugin_Continue;
	}
	int victimId = event.GetInt("userid");
	bool onLegend = Legends_SlotOfUserId(victimId) != -1;
	int slot = Legends_SlotOfUserId(event.GetInt("attacker"));
	if (!onLegend && slot == -1)
	{
		return Plugin_Continue;
	}
	Event copy = CreateEvent("player_death", true);
	if (copy == null)
	{
		return Plugin_Continue;
	}
	KillFeed_Copy(event, copy);
	char text[KILLFEED_TEXT_BYTES], icon[KILLFEED_TEXT_BYTES];
	copy.SetInt("customkill", 0);
	if (onLegend)
	{
		copy.SetString("weapon", KILLFEED_DEATH_ICON);
		copy.SetInt("death_flags", KillFeed_VictimFlags(event.GetInt("death_flags")));
		copy.SetInt("crit_type", KILLFEED_CRIT_FULL);
	}
	else
	{
		KillFeed_Text(g_Boss[slot].power, text, sizeof(text));
		KillFeed_Icon(g_Boss[slot].power, icon, sizeof(icon));
		copy.SetString("weapon", icon);
		if (text[0] != '\0')
		{
			copy.SetInt("assister", -1);
			copy.SetString("assister_fallback", text);
		}
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !IsFakeClient(client))
		{
			copy.FireToClient(client);
		}
	}
	copy.Cancel();
	event.BroadcastDisabled = true;
	if (!onLegend && s_cvKillFeed.IntValue >= 2)
	{
		KillFeed_Queue(slot, GetClientOfUserId(victimId), text);
	}
	return Plugin_Continue;
}

static void KillFeed_Copy(Event from, Event to)
{
	for (int i = 0; i < sizeof(s_sKillFeedInts); i++)
	{
		to.SetInt(s_sKillFeedInts[i], from.GetInt(s_sKillFeedInts[i]));
	}
	char value[64];
	for (int i = 0; i < sizeof(s_sKillFeedStrings); i++)
	{
		from.GetString(s_sKillFeedStrings[i], value, sizeof(value));
		to.SetString(s_sKillFeedStrings[i], value);
	}
}

/** One more kill of the legend in `slot` for its chat line; the first of a batch starts it. */
static void KillFeed_Queue(int slot, int victim, const char[] text)
{
	if (victim == 0 || text[0] == '\0')
	{
		return;
	}
	float now = GetEngineTime();
	if (s_iKillFeedKills[slot] > 0 && now - s_fKillFeedAt[slot] < KILLFEED_BATCH_STALE)
	{
		s_iKillFeedKills[slot]++;
		return;
	}
	s_iKillFeedKills[slot] = 1;
	s_fKillFeedAt[slot] = now;
	TitanChat_StyledName(victim, s_sKillFeedFirst[slot], sizeof(s_sKillFeedFirst[]),
		GetClientTeam(victim) == 2 ? "\x07FF4040" : "\x0799CCFF");
	Legends_Title(g_Boss[slot], s_sKillFeedTitle[slot], sizeof(s_sKillFeedTitle[]));
	Legends_TeamColor(g_Boss[slot], s_sKillFeedColor[slot], sizeof(s_sKillFeedColor[]));
	strcopy(s_sKillFeedText[slot], sizeof(s_sKillFeedText[]), text);
	CreateTimer(KILLFEED_BATCH_SECONDS, Timer_KillFeedLine, slot, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_KillFeedLine(Handle timer, int slot)
{
	int kills = s_iKillFeedKills[slot];
	s_iKillFeedKills[slot] = 0;
	if (kills == 0)
	{
		return Plugin_Stop;
	}
	char more[24];
	KillFeed_More(kills, more, sizeof(more));
	Titan_PrintNamed(0, "\x07%s%s\x01 \x07%s[%s]\x01 took out %s%s.", s_sKillFeedColor[slot], s_sKillFeedTitle[slot],
		s_sKillFeedColor[slot], s_sKillFeedText[slot], s_sKillFeedFirst[slot], more);
	return Plugin_Stop;
}
