// titan-chat interface (docs/game/ARCHITECTURE.md §10.3). FROZEN: implemented by
// titan-chat (sole owner of the say/say_team hooks); used optionally by
// titan-plus and titan-players.
#if defined _titan_chat_included
 #endinput
#endif
#define _titan_chat_included

typeset TitanChatInputCallback
{
	function void (int client, const char[] text, any data);
};

/**
 * Capture the client's NEXT chat line instead of broadcasting it (e.g. Titan+ tag
 * entry). Returns false when another capture is active. The callback receives ""
 * when the capture times out or the client leaves.
 */
native bool TitanChat_CaptureInput(int client, TitanChatInputCallback cb, any data = 0, float timeout = 30.0);

/** Cancel an active capture (the callback is not called). */
native void TitanChat_CancelCapture(int client);

/**
 * The player's name as chat shows it: title, name tags, symbols and name
 * colour, ending in white. False when the client is not in game.
 */
native bool TitanChat_FormatName(int client, char[] buffer, int maxlen);

/**
 * Styled name for chat lines about a player (command uses, rank, seed). Without
 * titan-chat it is the plain name in `fallbackColor`, then white.
 */
stock void TitanChat_StyledName(int client, char[] buffer, int maxlen, const char[] fallbackColor = "\x0799CCFF")
{
	if (GetFeatureStatus(FeatureType_Native, "TitanChat_FormatName") == FeatureStatus_Available
		&& TitanChat_FormatName(client, buffer, maxlen))
	{
		return;
	}
	Format(buffer, maxlen, "%s%N\x07FFFFFF", fallbackColor, client);
}

public SharedPlugin __pl_titan_chat = { name = "titan-chat", file = "titan-chat.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_chat_SetNTVOptional()
{
	MarkNativeAsOptional("TitanChat_CaptureInput");
	MarkNativeAsOptional("TitanChat_CancelCapture");
	MarkNativeAsOptional("TitanChat_FormatName");
}
#endif
