// titan-mvm: live test suite (test build only, `#if defined TITAN_LIVETEST`;
// docs/game/LIVE-TESTS.md). scripts/game/live loads an mvm_ map, adds RED bots,
// then runs `sm_titantest_mvm`:
//   - every mission of the map is listed with a name and a wave count;
//   - !mission and !missions open the menu, again after every change;
//   - a bot picks a mission, the bots vote yes: TF2 runs that mission;
//   - a vote that fails changes nothing and the next one has to wait;
//   - a vote that passes after a wave began switches when the wave is over;
//   - an admin's pick switches without a vote.
// Bots cannot see menus: Menu_Send hands theirs to this file. They vote with the
// command of TF2's vote panel, like players.

#define LIVETEST_CHANGES 3
#define LIVETEST_MAX_WAIT 45

enum
{
	LiveStep_Open,
	LiveStep_Pick,
	LiveStep_Changed,
	LiveStep_FailedVote,
	LiveStep_Cooldown,
	LiveStep_LateVote,
	LiveStep_Pending,
	LiveStep_AfterWave,
	LiveStep_Admin,
	LiveStep_AdminDone
}

static Menu g_hLiveMenu;            // the last menu a bot got
static MenuHandler g_LiveHandler;
static int g_iLiveBot;
static int g_iLiveStep;
static int g_iLiveWait;
static int g_iLiveChanges;
static bool g_bLiveAdmin;           // the bot picks as an admin
static char g_sLiveBefore[PLATFORM_MAX_PATH];
static char g_sLiveTarget[PLATFORM_MAX_PATH];

void LiveTest_Init()
{
	// Without a player nobody listens to this event, and NativeVotes cannot make it.
	HookEvent("vote_cast", LiveTest_OnVoteCast);
	RegServerCmd("sm_titantest_mvm", Command_LiveTestMissions, "Live test: the mission menu and votes of an mvm_ map");
	RegServerCmd("sm_titantest_mission_menu", Command_LiveTestMenu, "Live test: a bot runs a command; its menu is printed");
	RegServerCmd("sm_titantest_mission_vote", Command_LiveTestVote, "Live test: every RED bot votes option N (1: yes)");
}

public void LiveTest_OnVoteCast(Event event, const char[] name, bool dontBroadcast)
{
	LogMessage("[vote] %N votes option %d", event.GetInt("entityid"), event.GetInt("vote_option") + 1);
}

void LiveTest_OnMenu(Menu menu, int client, MenuHandler handler)
{
	delete g_hLiveMenu;
	g_hLiveMenu = menu;
	g_LiveHandler = handler;
	char text[256], info[PLATFORM_MAX_PATH];
	menu.GetTitle(text, sizeof(text));
	ReplaceString(text, sizeof(text), "\n", " | ");
	LogMessage("[menu] %N: %s", client, text);
	for (int i = 0; i < menu.ItemCount; i++)
	{
		int style;
		menu.GetItem(i, info, sizeof(info), style, text, sizeof(text));
		LogMessage("[menu]   %d. %s%s", i + 1, text, style == ITEMDRAW_DISABLED ? " (disabled)" : "");
	}
}

/** The bot chooses an item of its last menu, as a client's key press would. */
static void LiveTest_Select(int item)
{
	Menu menu = g_hLiveMenu;
	MenuHandler handler = g_LiveHandler;
	g_hLiveMenu = null;
	Call_StartFunction(null, handler);
	Call_PushCell(menu);
	Call_PushCell(MenuAction_Select);
	Call_PushCell(g_iLiveBot);
	Call_PushCell(item);
	Call_Finish();
	Call_StartFunction(null, handler);
	Call_PushCell(menu);
	Call_PushCell(MenuAction_End);
	Call_PushCell(MenuEnd_Selected);
	Call_PushCell(0);
	Call_Finish();
}

/** Menu_IsAdmin: SourceMod never gives a bot command access, so the test says which pick is an admin's. */
bool LiveTest_IsAdmin(int client)
{
	return g_bLiveAdmin && client == g_iLiveBot;
}

static bool LiveTest_FindBot()
{
	g_iLiveBot = 0;
	for (int i = 1; i <= MaxClients && g_iLiveBot == 0; i++)
	{
		g_iLiveBot = IsClientInGame(i) && IsFakeClient(i) && GetClientTeam(i) == 2 ? i : 0;
	}
	return g_iLiveBot != 0;
}

public Action Command_LiveTestMenu(int args)
{
	char command[256];
	GetCmdArgString(command, sizeof(command));
	if (LiveTest_FindBot())
	{
		FakeClientCommand(g_iLiveBot, "%s", command);
	}
	return Plugin_Handled;
}

public Action Command_LiveTestVote(int args)
{
	LiveTest_VoteAll(GetCmdArgInt(1));
	return Plugin_Handled;
}

static void LiveTest_VoteAll(int option)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && Vote_IsVoter(i))
		{
			FakeClientCommand(i, "vote 0 option%d", option);
		}
	}
}

public Action Command_LiveTestMissions(int args)
{
	TitanTest_Begin("mvm");
	ArrayList list = Catalog_Get();
	if (!TitanTest_Check(list != null && list.Length > 3, "the map has missions")
		|| !TitanTest_Check(LiveTest_FindBot(), "a bot is on RED")
		|| !TitanTest_Check(LibraryExists(NATIVEVOTES_LIBRARY), "NativeVotes is loaded"))
	{
		TitanTest_End();
		return Plugin_Handled;
	}
	MissionEntry entry;
	for (int i = 0; i < list.Length; i++)
	{
		list.GetArray(i, entry);
		TitanTest_Check(entry.label[0] != '\0' && entry.waves > 0, "%s: \"%s\", %d waves", entry.name, entry.label, entry.waves);
	}
	// Each vote here follows the last one at once.
	FindConVar("sm_vote_delay").IntValue = 0;
	FindConVar("nativevotes_vote_delay").IntValue = 0;
	// Only people count for it: the bots' wave would never begin.
	FindConVar("tf_mvm_min_players_to_start").IntValue = 0;
	g_fVoteAllowedAt = 0.0;
	g_iLiveStep = LiveStep_Open;
	g_iLiveWait = 0;
	g_iLiveChanges = 0;
	CreateTimer(1.0, Timer_LiveTest, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

static void LiveTest_Go(int step)
{
	g_iLiveStep = step;
	g_iLiveWait = 0;
}

static bool LiveTest_Runs(const char[] mission)
{
	char running[PLATFORM_MAX_PATH];
	Mvm_Popfile(running, sizeof(running));
	return StrEqual(running, mission, false);
}

/** Both commands open the menu; the last one stays open. */
static bool LiveTest_OpenMissions()
{
	static const char commands[][] = { "sm_mission", "sm_missions" };
	for (int i = 0; i < sizeof(commands); i++)
	{
		delete g_hLiveMenu;
		FakeClientCommand(g_iLiveBot, commands[i]);
		if (!TitanTest_Check(g_hLiveMenu != null && g_LiveHandler == Menu_OnTier, "%s opens the menu (after %d changes)", commands[i], g_iLiveChanges))
		{
			return false;
		}
	}
	return true;
}

/** Asks for a mission of the list that is not running: the target. */
static void LiveTest_Pick()
{
	ArrayList list = Catalog_Get();
	MissionEntry entry;
	Mvm_Popfile(g_sLiveBefore, sizeof(g_sLiveBefore));
	do
	{
		list.GetArray(GetRandomInt(0, list.Length - 1), entry);
	}
	while (StrEqual(entry.name, g_sLiveBefore, false));
	strcopy(g_sLiveTarget, sizeof(g_sLiveTarget), entry.name);

	char info[PLATFORM_MAX_PATH];
	LiveTest_OpenMissions();
	for (int level = 0; level < 2 && g_hLiveMenu != null; level++)
	{
		for (int i = 0; i < g_hLiveMenu.ItemCount; i++)
		{
			g_hLiveMenu.GetItem(i, info, sizeof(info));
			if (level == 0 ? StringToInt(info) == entry.tier : StrEqual(info, entry.name))
			{
				LiveTest_Select(i);
				break;
			}
		}
	}
}

static void LiveTest_RoundWin(int team)
{
	int entity = CreateEntityByName("game_round_win");
	DispatchSpawn(entity);
	SetVariantInt(team);
	AcceptEntityInput(entity, "SetTeam");
	AcceptEntityInput(entity, "RoundWin");
	RemoveEntity(entity);
}

public Action Timer_LiveTest(Handle timer)
{
	if (++g_iLiveWait > LIVETEST_MAX_WAIT || !LiveTest_FindBot())
	{
		TitanTest_Fail("timeout", "step %d (%s to %s)", g_iLiveStep, g_sLiveBefore, g_sLiveTarget);
		TitanTest_End();
		return Plugin_Stop;
	}
	switch (g_iLiveStep)
	{
		case LiveStep_Open:
		{
			if (Mission_BetweenWaves() && g_hSwitch == null)
			{
				LiveTest_Pick();
				TitanTest_Check(NativeVotes_IsVoteInProgress(), "a pick starts the vote for %s", g_sLiveTarget);
				LiveTest_Go(LiveStep_Pick);
			}
		}
		case LiveStep_Pick:
		{
			LiveTest_VoteAll(1);
			LiveTest_Go(LiveStep_Changed);
		}
		case LiveStep_Changed:
		{
			if (LiveTest_Runs(g_sLiveTarget) && g_hSwitch == null)
			{
				g_iLiveChanges++;
				TitanTest_Check(true, "the vote passed: %s to %s", g_sLiveBefore, g_sLiveTarget);
				LiveTest_Go(g_iLiveChanges < LIVETEST_CHANGES ? LiveStep_Open : LiveStep_FailedVote);
			}
		}
		case LiveStep_FailedVote:
		{
			if (g_iLiveWait == 1)
			{
				LiveTest_Pick();
			}
			else if (g_iLiveWait == 2)
			{
				LiveTest_VoteAll(2);
			}
			else if (!NativeVotes_IsVoteInProgress())
			{
				TitanTest_Check(LiveTest_Runs(g_sLiveBefore), "the vote failed: %s stays", g_sLiveBefore);
				LiveTest_Go(LiveStep_Cooldown);
			}
		}
		case LiveStep_Cooldown:
		{
			LiveTest_Pick();
			TitanTest_Check(!NativeVotes_IsVoteInProgress(), "no new vote right after a failed one");
			g_fVoteAllowedAt = 0.0;
			LiveTest_Go(LiveStep_LateVote);
		}
		case LiveStep_LateVote:
		{
			if (g_iLiveWait == 1)
			{
				LiveTest_Pick();
				// The wave's countdown, ending now.
				GameRules_SetProp("m_bAwaitingReadyRestart", 0);
				GameRules_SetPropFloat("m_flRestartRoundTime", GetGameTime() + 1.0);
			}
			else if (!Mission_BetweenWaves())
			{
				LiveTest_VoteAll(1);
				LiveTest_Go(LiveStep_Pending);
			}
		}
		case LiveStep_Pending:
		{
			if (g_iLiveWait == 5)
			{
				TitanTest_Check(g_bVotePending && LiveTest_Runs(g_sLiveBefore), "the vote passed during a wave: %s still runs", g_sLiveBefore);
				LiveTest_RoundWin(3);
				LiveTest_Go(LiveStep_AfterWave);
			}
		}
		case LiveStep_AfterWave:
		{
			if (LiveTest_Runs(g_sLiveTarget) && g_hSwitch == null)
			{
				TitanTest_Check(true, "the wave is over: %s runs", g_sLiveTarget);
				LiveTest_Go(LiveStep_Admin);
			}
		}
		case LiveStep_Admin:
		{
			g_bLiveAdmin = true;
			LiveTest_Pick();
			g_bLiveAdmin = false;
			TitanTest_Check(!NativeVotes_IsVoteInProgress(), "an admin's pick starts no vote");
			LiveTest_Go(LiveStep_AdminDone);
		}
		case LiveStep_AdminDone:
		{
			if (LiveTest_Runs(g_sLiveTarget) && g_hSwitch == null)
			{
				TitanTest_Check(true, "the admin switched to %s", g_sLiveTarget);
				LiveTest_OpenMissions();
				TitanTest_End();
				return Plugin_Stop;
			}
		}
	}
	return Plugin_Continue;
}
