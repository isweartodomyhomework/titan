// Shared chat helpers (ported from titan/function/broadcast.sp + gamemessage.sp).
// FROZEN for domains (§10.1.1). Text that came from the website MUST go through
// Titan_PrintRemote* (TitanAPI_SanitizeRemoteText + printed as "%s", never as a format).
#if defined _titan_common_chat_included
 #endinput
#endif
#define _titan_common_chat_included

#include <titan/api>
#include <titan/common/tag>

/** "\x07RRGGBB" color escapes (TF2 SayText2): the old titanblue, titanwhite, titangreen2, red and titanlightyellow. */
#define TITAN_COLOR_TAG     "\x074BDEFF"
#define TITAN_COLOR_DEFAULT "\x07FFFFFF"
#define TITAN_COLOR_GOOD    "\x0764E765"
#define TITAN_COLOR_BAD     "\x07FF4040"
#define TITAN_COLOR_GOLD    "\x07E0DA66"

/** "titan.tf | " (titantf/titan#664), the one chat tag: titan/common/tag.inc. */
#define TITAN_CHAT_TAG TITAN_TAG

/**
 * Chat message with the tag: the answer to a command, or an error. The format is plugin text only.
 * Rewards, unlocks, drops and game events had no tag in the old plugins: Titan_PrintPlain*.
 */
stock void Titan_PrintToChat(int client, const char[] format, any ...)
{
	char buffer[254];
	SetGlobalTransTarget(client);
	VFormat(buffer, sizeof(buffer), format, 3);
	PrintToChat(client, "%s%s", TITAN_CHAT_TAG, buffer);
}

stock void Titan_PrintToChatAll(const char[] format, any ...)
{
	char buffer[254];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !IsFakeClient(client))
		{
			SetGlobalTransTarget(client);
			VFormat(buffer, sizeof(buffer), format, 2);
			PrintToChat(client, "%s%s", TITAN_CHAT_TAG, buffer);
		}
	}
}

/** Chat message without the tag (rewards, unlocks, drops, game events), in titanwhite. */
stock void Titan_PrintPlain(int client, const char[] format, any ...)
{
	char buffer[254];
	SetGlobalTransTarget(client);
	VFormat(buffer, sizeof(buffer), format, 3);
	PrintToChat(client, "\x01%s%s", TITAN_TAG_TEXT_COLOR, buffer);
}

stock void Titan_PrintPlainAll(const char[] format, any ...)
{
	char buffer[254];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !IsFakeClient(client))
		{
			SetGlobalTransTarget(client);
			VFormat(buffer, sizeof(buffer), format, 2);
			PrintToChat(client, "\x01%s%s", TITAN_TAG_TEXT_COLOR, buffer);
		}
	}
}

/**
 * Print website text (news, global chat, welcome, sponsor) safely: sanitised
 * with TitanAPI_SanitizeRemoteText and passed as an argument, never a format.
 * `client` 0 = everyone. No tag, as in the old plugins.
 */
stock void Titan_PrintRemote(int client, const char[] prefix, const char[] remoteText)
{
	char text[254];
	strcopy(text, sizeof(text), remoteText);
	TitanAPI_SanitizeRemoteText(text, sizeof(text));
	if (client == 0)
	{
		PrintToChatAll("\x01%s%s%s", prefix, TITAN_COLOR_DEFAULT, text);
	}
	else
	{
		PrintToChat(client, "\x01%s%s%s", prefix, TITAN_COLOR_DEFAULT, text);
	}
}

/** Centered HUD hint (legacy game message helper). */
stock void Titan_PrintHint(int client, const char[] format, any ...)
{
	char buffer[254];
	SetGlobalTransTarget(client);
	VFormat(buffer, sizeof(buffer), format, 3);
	PrintHintText(client, "%s", buffer);
}
