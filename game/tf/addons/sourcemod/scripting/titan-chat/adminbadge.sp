// titan-chat: the admin XP rank badge of staff (#1164, `profile.adminBadge`).
// Everyone sees the rank in its colour before the name ("[Warden]"); staff
// viewers (admin flag `b`, override `sm_adminlevel`) also see the level
// ("[Warden Lv 7]"): Say_Broadcast sends them their own copy of the line.
// Other plugins' names (TitanChat_FormatName) show the rank only.
// `!adminlevel` lists the rank and level of the staff in game (staff only).
// Rank colours as on the website (components/admin-xp/rank-badge.tsx), Recruit
// a lighter grey to read on the dark chat.

#define ADMIN_BADGE_MAX 64

static const char g_sAdminRanks[][] = { "recruit", "warden", "sentinel", "marshal", "overseer", "paragon" };
static const char g_sAdminRankColors[][] = { "9CA3AF", "2B7FD0", "0F9488", "C2621A", "8A45EE", "B8860B" };

void AdminBadge_Init()
{
	RegAdminCmd("sm_adminlevel", AdminBadge_Command, ADMFLAG_GENERIC, "sm_adminlevel - admin XP rank and level of the staff in game");
}

/** Read `profile.adminBadge` into the cache (rank "" = no badge). */
void AdminBadge_Load(int client, ChatCache c)
{
	c.adminLevel = 0;
	c.adminRankName[0] = '\0';
	if (!TitanAPI_GetString(client, "profile.adminBadge.rank", c.adminRank, sizeof(c.adminRank))
		|| !TitanAPI_GetString(client, "profile.adminBadge.rankName", c.adminRankName, sizeof(c.adminRankName)))
	{
		c.adminRank[0] = '\0';
		c.adminRankName[0] = '\0';
		return;
	}
	Chat_StripColorBytes(c.adminRankName);
	if (c.adminRank[0] == '\0' || c.adminRankName[0] == '\0')
	{
		c.adminRank[0] = '\0';
		return;
	}
	int level;
	if (TitanAPI_GetInt(client, "profile.adminBadge.level", level) && level > 0)
	{
		c.adminLevel = level;
	}
}

/** True when `viewer` sees admin levels (staff: flag `b`, override `sm_adminlevel`). */
bool AdminBadge_IsStaffViewer(int viewer)
{
	return CheckCommandAccess(viewer, "sm_adminlevel", ADMFLAG_GENERIC, false);
}

static void AdminBadge_Color(const char[] rank, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sAdminRankColors[0]);
	for (int i = 0; i < sizeof(g_sAdminRanks); i++)
	{
		if (StrEqual(rank, g_sAdminRanks[i]))
		{
			strcopy(out, maxlen, g_sAdminRankColors[i]);
			return;
		}
	}
}

/** "\x07RRGGBB[Rank] " (with the level: "[Rank Lv N] "), or "" without a badge. */
void AdminBadge_Format(int client, bool withLevel, char[] out, int maxlen)
{
	out[0] = '\0';
	if (g_Cache[client].adminRank[0] == '\0')
	{
		return;
	}
	char color[8];
	AdminBadge_Color(g_Cache[client].adminRank, color, sizeof(color));
	if (withLevel && g_Cache[client].adminLevel > 0)
	{
		Format(out, maxlen, "\x07%s[%s Lv %d] ", color, g_Cache[client].adminRankName, g_Cache[client].adminLevel);
	}
	else
	{
		Format(out, maxlen, "\x07%s[%s] ", color, g_Cache[client].adminRankName);
	}
}

/**
 * The staff viewers' copy of a chat line of `client`: the rank badge in `line`
 * with the level added. False (and `out` untouched) when it reads the same.
 */
bool AdminBadge_StaffLine(int client, const char[] line, char[] out, int maxlen)
{
	if (g_Cache[client].adminRank[0] == '\0' || g_Cache[client].adminLevel <= 0)
	{
		return false;
	}
	char rankOnly[ADMIN_BADGE_MAX], withLevel[ADMIN_BADGE_MAX];
	AdminBadge_Format(client, false, rankOnly, sizeof(rankOnly));
	AdminBadge_Format(client, true, withLevel, sizeof(withLevel));
	strcopy(out, maxlen, line);
	return ReplaceStringEx(out, maxlen, rankOnly, withLevel) != -1;
}

public Action AdminBadge_Command(int client, int args)
{
	int shown;
	char badge[ADMIN_BADGE_MAX];
	for (int target = 1; target <= MaxClients; target++)
	{
		if (!Chat_IsHuman(target) || g_Cache[target].adminRank[0] == '\0')
		{
			continue;
		}
		AdminBadge_Format(target, true, badge, sizeof(badge));
		ReplyToCommand(client, "%s %s%N", CHAT_TAG, badge, target);
		shown++;
	}
	if (shown == 0)
	{
		ReplyToCommand(client, "%s No staff with an admin rank is in game.", CHAT_TAG);
	}
	return Plugin_Handled;
}
