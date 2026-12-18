// Chat/hint formatting shared by the economy modules (legacy
// PrintItemMessage(All), FormatNotificationMessage, GetRarityColor,
// FormatNumberFloat). Text is plugin-controlled; player names are passed as
// arguments, never as format strings.

// Display_RarityColor, Display_Xp and Display_Progression are in pure.sp.

/** "<name> has <method>: " prefix of item/loot announcements. */
void Display_Notification(int client, const char[] method, char[] out, int maxlen)
{
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Format(out, maxlen, "%s has %s: ", name, method);
}

/** Announcement to every human who enabled item notifications. */
void Display_ItemMessageAll(const char[] text)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Economy_IsHuman(i) && g_bItemNotify[i])
		{
			Titan_PrintLine(i, "\x01", text);
		}
	}
}

/** Announcement to one client (item notifications on). */
void Display_ItemMessage(int client, const char[] text)
{
	if (Economy_IsHuman(client) && g_bItemNotify[client])
	{
		Titan_PrintLine(client, "\x01", text);
	}
}

/** Legacy Client_NotInScore: the scoreboard is not held open. */
bool Display_NotInScore(int client)
{
	return (GetClientButtons(client) & IN_SCORE) == 0;
}
