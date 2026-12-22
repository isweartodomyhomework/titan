// The in-game casino gate (CEO, 12 Dec 2026): the website's rule for the
// casino, coinflips, bounties, the farm, the lottery, giveaways and chest
// opening (apps/server/src/lib/age-gate.ts `arcadeGate`), read from the
// player's private `arcade` snapshot section (game-contract
// domains/casino-arcade.ts: { adult }). Every gated command and menu row
// goes through these stocks: only a live-loaded player whose linked account
// confirmed 18 or older may play. Anything unknown (no linked account or
// answer, no session yet, loaded from the offline cache, API down) is refused
// with one line, TITAN_ARCADE_REFUSAL. The section's `enabled` field (the
// old `arcade` flag, always true since #1377) is not read.
// titan-api loads the section once per connect and refetches it when its rev
// rises (the answer changed on titan.tf), so these reads stay cheap and
// current. Not for hot paths (OnGameFrame, HUD ticks).
// A refusal does not trust that push alone: it asks titan-api for the
// player's `arcade` section again (async, at most once per
// TITAN_ARCADE_RECHECK_SECONDS per player and plugin), and a gated command
// waits up to TITAN_ARCADE_RECHECK_WAIT for that answer before it refuses, so
// the first command after confirming on titan.tf runs without a reconnect.
#if defined _titan_arcade_included
 #endinput
#endif
#define _titan_arcade_included

#include <titan/api>
#include <titan/common/chat>

/**
 * After the "titan.tf | " tag: 54 visible characters. titan.tf/arcade is the page with
 * the confirm step (sign in with Steam, answer once); the answer reaches this
 * server through the `arcade` rev within seconds, no reconnect needed.
 */
#define TITAN_ARCADE_REFUSAL "Confirm you're 18+ at " ... TITAN_COLOR_GOLD ... "titan.tf/arcade" ... TITAN_COLOR_DEFAULT ... ", then try again."

/** A refused player's `arcade` section is refetched at most this often (per plugin). */
#define TITAN_ARCADE_RECHECK_SECONDS 10.0
/** How long a refused command waits for that refetch before it refuses. */
#define TITAN_ARCADE_RECHECK_WAIT 1.5
#define TITAN_ARCADE_RECHECK_TICK 0.1

// Per client slot: the userid and engine time of the last refetch.
stock int g_iTitanArcadeRecheckUser[MAXPLAYERS + 1];
stock float g_fTitanArcadeRecheckAt[MAXPLAYERS + 1];

// 1 and 2 since before #1377 (0 was the `arcade` flag off): titan_livetest_arcade forces these numbers.
enum TitanArcade
{
	TitanArcade_Refused = 1, // not confirmed 18+, or unknown: one line, nothing happens
	TitanArcade_Allowed
};

#if defined TITAN_LIVETEST
/**
 * Test build only (docs/game/LIVE-TESTS.md, never shipped): the state the
 * titan-livetest convar `titan_livetest_arcade` forces on bots, which have no
 * Steam account to link; -1 when unset, not a TitanArcade value, or for anyone else.
 */
stock int TitanArcade_TestState(int client)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || !IsFakeClient(client))
	{
		return -1;
	}
	ConVar forced = FindConVar("titan_livetest_arcade");
	int state = forced == null ? -1 : forced.IntValue;
	return state == view_as<int>(TitanArcade_Refused) || state == view_as<int>(TitanArcade_Allowed) ? state : -1;
}

/** Test build only: one console line per gated command, read by the live `arcade` suite. */
stock void TitanArcade_TestLog(int client, bool pass)
{
	char cmd[64];
	GetCmdArg(0, cmd, sizeof(cmd));
	PrintToServer("[TITAN ARCADE] %s client=%d -> %s", cmd, client, pass ? "pass" : "handled");
}
#endif

/** Whether `client` is a connected human (the gate does not apply to the console or bots). */
stock bool TitanArcade_IsHuman(int client)
{
#if defined TITAN_LIVETEST
	if (TitanArcade_TestState(client) >= 0)
	{
		return true;
	}
#endif
	return client > 0 && client <= MaxClients && IsClientInGame(client) && !IsFakeClient(client);
}

/**
 * The decision for one live `arcade` section ({ adult }) while titan-api is
 * `online` or not: only a confirmed 18+ answer with the API up plays. Null or
 * malformed is Refused; `enabled` is ignored.
 */
stock TitanArcade TitanArcade_FromSection(JSONObject section, bool online)
{
	if (section == null || !section.HasKey("adult"))
	{
		return TitanArcade_Refused;
	}
	return section.GetBool("adult") && online ? TitanArcade_Allowed : TitanArcade_Refused;
}

/** The gate for one human player; fails closed (Refused) whenever the section is not live. */
stock TitanArcade TitanArcade_State(int client)
{
#if defined TITAN_LIVETEST
	int forced = TitanArcade_TestState(client);
	if (forced >= 0)
	{
		return view_as<TitanArcade>(forced);
	}
#endif
	if (!TitanArcade_IsHuman(client) || !LibraryExists(TITAN_API_LIBRARY)
		|| !TitanAPI_IsPlayerLoaded(client) || TitanAPI_IsPlayerFromCache(client))
	{
		return TitanArcade_Refused;
	}
	// Live sections only (null when loaded from the cache); `{ error }` before the session.
	JSONObject section = view_as<JSONObject>(TitanAPI_GetJSON(client, "arcade"));
	TitanArcade state = TitanArcade_FromSection(section, TitanAPI_IsOnline());
	delete section;
	return state;
}

/**
 * The rate limit of the refetch: due for a new player in the slot (another
 * userid), or once TITAN_ARCADE_RECHECK_SECONDS passed since the last one.
 */
stock bool TitanArcade_RecheckDue(int lastUser, float lastAt, int user, float now)
{
	return lastUser != user || now - lastAt >= TITAN_ARCADE_RECHECK_SECONDS;
}

/**
 * A refused human: ask titan-api for their `arcade` section again (async
 * GET, never blocks), rate-limited per player. True when the refetch was
 * asked for; false while titan-api is down or the player is not loaded,
 * within the rate limit, and for the live tests' forced states.
 */
stock bool TitanArcade_Recheck(int client)
{
#if defined TITAN_LIVETEST
	if (TitanArcade_TestState(client) >= 0)
	{
		return false;
	}
#endif
	if (!TitanArcade_IsHuman(client) || !LibraryExists(TITAN_API_LIBRARY)
		|| !TitanAPI_IsOnline() || !TitanAPI_IsPlayerLoaded(client))
	{
		return false;
	}
	int user = GetClientUserId(client);
	float now = GetEngineTime();
	if (!TitanArcade_RecheckDue(g_iTitanArcadeRecheckUser[client], g_fTitanArcadeRecheckAt[client], user, now))
	{
		return false;
	}
	g_iTitanArcadeRecheckUser[client] = user;
	g_fTitanArcadeRecheckAt[client] = now;
	TitanAPI_RefreshPlayer(client, "arcade");
	return true;
}

/**
 * Inside a gated command that was refused: after a refetch was asked for
 * (TitanArcade_Recheck), hold the command until the fresh section allows it
 * (then run it again as the player typed it) or TITAN_ARCADE_RECHECK_WAIT
 * passes (then the refusal line).
 */
stock void TitanArcade_HoldCommand(int client)
{
	char cmd[64], args[192], line[260];
	GetCmdArg(0, cmd, sizeof(cmd));
	GetCmdArgString(args, sizeof(args));
	if (args[0] != '\0')
	{
		Format(line, sizeof(line), "%s %s", cmd, args);
	}
	else
	{
		strcopy(line, sizeof(line), cmd);
	}
	DataPack pack;
	CreateDataTimer(TITAN_ARCADE_RECHECK_TICK, TitanArcade_HeldTick, pack, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteCell(GetClientUserId(client));
	pack.WriteFloat(GetEngineTime() + TITAN_ARCADE_RECHECK_WAIT);
	pack.WriteCell(GetCmdReplySource());
	pack.WriteString(line);
}

/** A held command: run it once allowed, refuse at the deadline. */
stock Action TitanArcade_HeldTick(Handle timer, DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	float deadline = pack.ReadFloat();
	ReplySource source = view_as<ReplySource>(pack.ReadCell());
	char line[260];
	pack.ReadString(line, sizeof(line));
	if (client == 0)
	{
		return Plugin_Stop;
	}
	if (TitanArcade_State(client) == TitanArcade_Allowed)
	{
		ReplySource previous = SetCmdReplySource(source);
		FakeClientCommand(client, "%s", line);
		SetCmdReplySource(previous);
		return Plugin_Stop;
	}
	if (GetEngineTime() < deadline)
	{
		return Plugin_Continue;
	}
	TitanArcade_Refuse(client);
	return Plugin_Stop;
}

/** The one refusal line. */
stock void TitanArcade_Refuse(int client)
{
	Titan_PrintToChat(client, TITAN_ARCADE_REFUSAL);
#if defined TITAN_LIVETEST
	char plain[128];
	TitanArcade_PlainRefusal(plain, sizeof(plain));
	PrintToServer("[TITAN ARCADE] refusal to client=%d: titan.tf | %s", client, plain);
#endif
}

/** The refusal line as players read it: the colour codes taken out. */
stock int TitanArcade_PlainRefusal(char[] buffer, int maxlength)
{
	char raw[128];
	strcopy(raw, sizeof(raw), TITAN_ARCADE_REFUSAL);
	int n = 0;
	for (int i = 0; raw[i] != '\0' && n < maxlength - 1; i++)
	{
		if (raw[i] == '\x07')
		{
			i += 6; // \x07RRGGBB
			continue;
		}
		if (raw[i] == '\x01')
		{
			continue;
		}
		buffer[n++] = raw[i];
	}
	buffer[n] = '\0';
	return n;
}

/**
 * Before a play, bet or chest opening that did not start from a gated command
 * (menu rows, a duel invitation): true when allowed; otherwise false after the
 * refusal line.
 */
stock bool TitanArcade_CanPlay(int client)
{
	TitanArcade state = TitanArcade_State(client);
	if (state == TitanArcade_Refused && TitanArcade_IsHuman(client))
	{
		// A menu row cannot be replayed: refetch for the retry the line asks for.
		TitanArcade_Recheck(client);
		TitanArcade_Refuse(client);
	}
	return state == TitanArcade_Allowed;
}

/**
 * The first line of every gated command:
 *     Action gate;
 *     if (!TitanArcade_Command(client, gate)) return gate;
 * false with `result` Plugin_Handled when refused: the refusal line at once,
 * or, when the player's section is being refetched, the command held for the
 * fresh answer (TitanArcade_HoldCommand). The server console and bots pass
 * through to the handler, which already ignores them.
 */
stock bool TitanArcade_Command(int client, Action &result)
{
	result = Plugin_Handled;
	if (!TitanArcade_IsHuman(client))
	{
		return true;
	}
	bool pass = TitanArcade_State(client) == TitanArcade_Allowed;
	if (!pass)
	{
		if (TitanArcade_Recheck(client))
		{
			TitanArcade_HoldCommand(client);
		}
		else
		{
			TitanArcade_Refuse(client);
		}
	}
#if defined TITAN_LIVETEST
	TitanArcade_TestLog(client, pass);
#endif
	return pass;
}
