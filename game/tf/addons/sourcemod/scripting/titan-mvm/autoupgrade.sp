// titan-mvm: optional auto-upgrade (titantf/titan#817, #1327).
//
//   sm_autoupgrade   players: turns auto-upgrade on or off (the same switch as !settings > General)
//
// The choice is the account setting mvmAutoUpgrade (packages/contracts/src/player-settings.ts,
// !settings > General and the website), read through titan-api. It is off for every player who
// never turned it on. Before #1327 the choice was the clientprefs cookie titan_mvm_autoupgrade:
// a player whose cookie still says 1 (they typed !autoupgrade or used the old menu item) gets the
// setting turned on once, the first time they are seen after titan-api has the setting, and the
// cookie is cleared, so a later "off" in !settings stays off. An empty or 0 cookie changes nothing.
// Without titan-api the switch lasts until the player leaves.
//
// While a player who turned it on stands in an upgrade station, alive on RED, their cash goes to
// their class's plan, in order: a step buys its upgrade one level at a time until TF2 turns it down
// (capped, or not for the item in that slot), then the plan goes on with the next step. When the
// next step costs more than the cash left, it waits for more cash instead of buying something further
// down. It runs again whenever the cash changes (pickups, wave bonus, a refund), at each wave start,
// after a lost wave and when the map switches the station to another list.
//
// The station's list is the one TF2 uses now: its stock list, or a custom list such as the Machine
// Attacks lists (scripts/ma_pu) that episodes 7 and 8 switch to. A plan step the list does not have
// is skipped, so the plans name the stock upgrades and, after them, the Machine Attacks class
// upgrades. Buys go through TF2's own upgrade command, as !upgrades does (upgrade-menu.sp), so TF2
// keeps the prices, the caps, the checkpoint of a lost wave and its own full refund on a class
// change. Manual buys stay as they are, only the player's own cash is spent, and bots never auto-buy.
//
// Plans: configs/titan-mvm-autoupgrade.txt (setup.sh installs it), one step per line,
// "<class> <slot> <upgrade attribute>", slot one of primary, secondary, melee, sapper, pda, watch or
// player. A server without that file uses the same plans built into autoupgrade-data.sp.
// Log lines (grep "autoupgrade:"):
//   autoupgrade: default off for players who never turned it on (setting mvmAutoUpgrade, !settings > General)
//   autoupgrade: <player> bought <upgrade> (MA|stock|custom) x<levels> for $<spent> as <class>, $<left> left
//   autoupgrade: <player> turned it on|off with !autoupgrade
//   autoupgrade: <player> had it on before #1327 (cookie titan_mvm_autoupgrade): turned on in !settings
//
// Each player gets one chat line about it when a mission starts (their first spawn on RED with that
// mission) and, while it is off, the first time they step into an upgrade station on the map.

#undef REQUIRE_EXTENSIONS
#include <clientprefs>
#define REQUIRE_EXTENSIONS

#include "autoupgrade-data.sp"

#define AUTO_SETTING "mvmAutoUpgrade"
#define AUTO_WHERE "!settings > General"

static bool s_bAutoReady;
static Cookie s_hAutoCookie;
static int s_iAutoUser[MAXPLAYERS + 1];
static bool s_bAutoLocal[MAXPLAYERS + 1];
static bool s_bAutoMoved[MAXPLAYERS + 1];
static int s_iAutoCash[MAXPLAYERS + 1];
static int s_iAutoClass[MAXPLAYERS + 1];
static StringMap s_hAutoRefused[MAXPLAYERS + 1];
static bool s_bAutoStationHint[MAXPLAYERS + 1];
static char s_sAutoMissionHint[MAXPLAYERS + 1][64];

/** From UpgradeFiles_OnMapStart: registers once, reloads the plans, forgets the last map's list. */
void AutoUpgrade_OnMapStart()
{
	if (!s_bAutoReady)
	{
		s_bAutoReady = true;
		if (GetFeatureStatus(FeatureType_Native, "Cookie.Cookie") == FeatureStatus_Available)
		{
			// Only read to carry an old "on" over to the setting (#1327).
			s_hAutoCookie = new Cookie("titan_mvm_autoupgrade", "MvM auto-upgrade before #1327 (now the setting mvmAutoUpgrade)", CookieAccess_Private);
		}
		RegConsoleCmd("sm_autoupgrade", Command_AutoUpgrade, "Turn MvM auto-upgrade on or off: in an upgrade station it spends your cash on your class's upgrade plan");
		HookEventEx("mvm_begin_wave", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("mvm_wave_failed", AutoUpgrade_OnRetry, EventHookMode_PostNoCopy);
		HookEventEx("upgrades_file_changed", AutoUpgrade_OnRetry);
		HookEventEx("player_spawn", AutoUpgrade_OnSpawn);
		HookEntityOutput("func_upgradestation", "OnStartTouch", AutoUpgrade_OnStationTouch);
	}
	LogMessage("autoupgrade: default off for players who never turned it on (setting %s, %s)", AUTO_SETTING, AUTO_WHERE);
	AutoUpgrade_DataOnMapStart();
	AutoUpgrade_Retry();
	for (int client = 1; client <= MaxClients; client++)
	{
		s_bAutoStationHint[client] = false;
		s_sAutoMissionHint[client][0] = '\0';
	}
	CreateTimer(1.0, AutoUpgrade_Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** The mission-start hint: a player's first spawn on RED with this mission (#1302). */
void AutoUpgrade_OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int user = event.GetInt("userid");
	int client = GetClientOfUserId(user);
	if (client < 1 || IsFakeClient(client) || !Mvm_Playing())
	{
		return;
	}
	AutoUpgrade_Own(client);
	char popfile[64];
	Mvm_Popfile(popfile, sizeof(popfile));
	if (popfile[0] == '\0' || StrEqual(popfile, s_sAutoMissionHint[client], false))
	{
		return;
	}
	strcopy(s_sAutoMissionHint[client], sizeof(s_sAutoMissionHint[]), popfile);
	CreateTimer(3.0, AutoUpgrade_MissionHint, user, TIMER_FLAG_NO_MAPCHANGE);
}

Action AutoUpgrade_MissionHint(Handle timer, int user)
{
	int client = GetClientOfUserId(user);
	if (client < 1 || !IsClientInGame(client) || TF2_GetClientTeam(client) != TFTeam_Red)
	{
		return Plugin_Stop;
	}
	if (AutoUpgrade_IsOn(client))
	{
		Titan_PrintToChat(client, "Auto-upgrade is on: upgrade stations spend your cash on your class's upgrades. Turn it off in %s or with !autoupgrade.", AUTO_WHERE);
	}
	else
	{
		Titan_PrintToChat(client, "Tip: turn on auto-upgrade in %s (or type !autoupgrade) and upgrade stations buy your class's upgrades for you.", AUTO_WHERE);
	}
	return Plugin_Stop;
}

/** The station hint: the first time on the map a player with auto-upgrade off steps in (#1302). */
void AutoUpgrade_OnStationTouch(const char[] output, int caller, int activator, float delay)
{
	if (activator < 1 || activator > MaxClients || !IsClientInGame(activator) || IsFakeClient(activator))
	{
		return;
	}
	AutoUpgrade_Own(activator);
	if (s_bAutoStationHint[activator] || AutoUpgrade_IsOn(activator))
	{
		return;
	}
	s_bAutoStationHint[activator] = true;
	Titan_PrintToChat(activator, "Tip: auto-upgrade buys your class's upgrades here for you. Turn it on in %s or with !autoupgrade.", AUTO_WHERE);
}

/** Wave start, lost wave, or the map switched the station's list (Machine Attacks). */
void AutoUpgrade_OnRetry(Event event, const char[] name, bool dontBroadcast)
{
	AutoUpgrade_Retry();
}

/** Every player is tried again, upgrades TF2 turned down included. */
static void AutoUpgrade_Retry()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iAutoCash[client] = -1;
		delete s_hAutoRefused[client];
	}
}

public Action Command_AutoUpgrade(int client, int args)
{
	if (client == 0)
	{
		ReplyToCommand(client, "[titan-mvm] Players turn auto-upgrade on or off in game.");
		return Plugin_Handled;
	}
	AutoUpgrade_Own(client);
	bool on = !AutoUpgrade_IsOn(client);
	if (args > 0)
	{
		char arg[8];
		GetCmdArg(1, arg, sizeof(arg));
		on = StrEqual(arg, "on", false) || StrEqual(arg, "1");
	}
	AutoUpgrade_Set(client, on);
	return Plugin_Handled;
}

/** Saves the choice (the account setting, or this session without titan-api) and tells the player. */
static void AutoUpgrade_Set(int client, bool on)
{
	if (AutoUpgrade_HasApi(client))
	{
		TitanAPI_SetSetting(client, AUTO_SETTING, on ? 1 : 0);
	}
	s_bAutoLocal[client] = on;
	LogMessage("autoupgrade: %L turned it %s with !autoupgrade", client, on ? "on" : "off");
	if (!on)
	{
		Titan_PrintToChat(client, "Auto-upgrade is off: you buy your own upgrades.");
		return;
	}
	s_iAutoCash[client] = -1;
	int class = view_as<int>(TF2_GetPlayerClass(client));
	char plan[192];
	AutoStep step;
	bool known = AutoUpgrade_Refresh();
	for (int i = 0; class > 0 && class < sizeof(g_hAutoPlans) && i < g_hAutoPlans[class].Length; i++)
	{
		g_hAutoPlans[class].GetArray(i, step);
		if (known && !AutoUpgrade_ListHas(step))
		{
			continue;
		}
		if (plan[0] != '\0')
		{
			StrCat(plan, sizeof(plan), ", ");
		}
		StrCat(plan, sizeof(plan), step.attr);
	}
	if (plan[0] == '\0')
	{
		strcopy(plan, sizeof(plan), "nothing for this class");
	}
	Titan_PrintToChat(client, "Auto-upgrade is on: in an upgrade station your cash buys, in order (what the station has): %s. Turn it off in %s or with !autoupgrade.", plan, AUTO_WHERE);
}

/** Resets a client's state when the slot changed hands. */
static void AutoUpgrade_Own(int client)
{
	int user = GetClientUserId(client);
	if (s_iAutoUser[client] == user)
	{
		return;
	}
	s_iAutoUser[client] = user;
	s_bAutoLocal[client] = false;
	s_bAutoMoved[client] = false;
	s_iAutoCash[client] = -1;
	s_iAutoClass[client] = 0;
	s_bAutoStationHint[client] = false;
	s_sAutoMissionHint[client][0] = '\0';
	delete s_hAutoRefused[client];
}

static bool AutoUpgrade_HasApi(int client)
{
	return g_bApi && TitanAPI_IsPlayerLoaded(client);
}

/** The player's setting (off when they never chose); without titan-api, this session's switch. */
static bool AutoUpgrade_IsOn(int client)
{
	if (!AutoUpgrade_HasApi(client))
	{
		return s_bAutoLocal[client];
	}
	AutoUpgrade_Move(client);
	int value;
	return TitanAPI_GetSetting(client, AUTO_SETTING, value) && value != 0;
}

/**
 * Once per player: an "on" from the old cookie becomes the setting (#1327). Waits until the
 * cookies are in and titan-api's settings have the key (an API without it would drop the write).
 */
static void AutoUpgrade_Move(int client)
{
	int value;
	if (s_bAutoMoved[client] || s_hAutoCookie == null || !AreClientCookiesCached(client)
		|| !TitanAPI_GetSetting(client, AUTO_SETTING, value))
	{
		return;
	}
	s_bAutoMoved[client] = true;
	char old[4];
	s_hAutoCookie.Get(client, old, sizeof(old));
	if (old[0] == '\0')
	{
		return;
	}
	s_hAutoCookie.Set(client, "");
	if (old[0] == '1' && value == 0)
	{
		TitanAPI_SetSetting(client, AUTO_SETTING, 1);
		LogMessage("autoupgrade: %L had it on before #1327 (cookie titan_mvm_autoupgrade): turned on in !settings", client);
	}
}

Action AutoUpgrade_Tick(Handle timer)
{
	bool checked = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || IsFakeClient(client))
		{
			continue;
		}
		AutoUpgrade_Own(client);
		if (!AutoUpgrade_IsOn(client))
		{
			// Turned on again later (!settings, the website): try at once, not at the next cash change.
			s_iAutoCash[client] = -1;
			continue;
		}
		if (!IsPlayerAlive(client) || TF2_GetClientTeam(client) != TFTeam_Red || !GetEntProp(client, Prop_Send, "m_bInUpgradeZone"))
		{
			continue;
		}
		if (!checked)
		{
			if (!Mvm_Playing())
			{
				return Plugin_Continue;
			}
			checked = true;
		}
		int class = view_as<int>(TF2_GetPlayerClass(client));
		if (class != s_iAutoClass[client])
		{
			s_iAutoClass[client] = class;
			s_iAutoCash[client] = -1;
			delete s_hAutoRefused[client];
		}
		if (GetEntProp(client, Prop_Send, "m_nCurrency") == s_iAutoCash[client])
		{
			continue;
		}
		AutoUpgrade_Spend(client, class);
		s_iAutoCash[client] = GetEntProp(client, Prop_Send, "m_nCurrency");
	}
	return Plugin_Continue;
}

/** One batch: the plan in order, inside one MvM_UpgradesBegin/Done session like the station panel. */
static void AutoUpgrade_Spend(int client, int class)
{
	if (class < 1 || class >= sizeof(g_hAutoPlans) || g_hAutoPlans[class].Length == 0 || !AutoUpgrade_Refresh())
	{
		return;
	}
	char kind[8];
	AutoUpgrade_ListKind(kind, sizeof(kind));
	int start = GetEntProp(client, Prop_Send, "m_nCurrency");
	int count = 0;
	bool begun = false, waiting = false;
	char bought[256], part[AUTO_ATTR_LEN + 8];
	AutoStep step;
	AutoEntry entry;
	for (int s = 0; s < g_hAutoPlans[class].Length && !waiting && count < AUTO_MAX_BUYS; s++)
	{
		g_hAutoPlans[class].GetArray(s, step);
		int group = step.slot == AUTO_SLOT_PLAYER ? AUTO_GROUP_PLAYER : AUTO_GROUP_ITEM;
		for (int i = 0; i < g_hAutoList.Length && !waiting && count < AUTO_MAX_BUYS; i++)
		{
			g_hAutoList.GetArray(i, entry);
			if (entry.group != group || !StrEqual(entry.attr, step.attr, false) || AutoUpgrade_IsRefused(client, step.slot, i))
			{
				continue;
			}
			int levels = 0;
			int before = GetEntProp(client, Prop_Send, "m_nCurrency");
			while (count < AUTO_MAX_BUYS)
			{
				int cash = GetEntProp(client, Prop_Send, "m_nCurrency");
				if (cash < entry.cost)
				{
					waiting = true;
					break;
				}
				if (!begun)
				{
					AutoUpgrade_Session(client, true);
					begun = true;
				}
				if (!AutoUpgrade_BuyOne(client, step.slot, i, cash))
				{
					AutoUpgrade_SetRefused(client, step.slot, i);
					break;
				}
				levels++;
				count++;
			}
			if (levels > 0)
			{
				int now = GetEntProp(client, Prop_Send, "m_nCurrency");
				LogMessage("autoupgrade: %L bought %s (%s) x%d for $%d as %s, $%d left", client, entry.attr, kind, levels, before - now, g_AutoClassNames[class], now);
				if (bought[0] != '\0')
				{
					StrCat(bought, sizeof(bought), ", ");
				}
				strcopy(part, sizeof(part), entry.attr);
				if (levels > 1)
				{
					Format(part, sizeof(part), "%s x%d", part, levels);
				}
				StrCat(bought, sizeof(bought), part);
			}
		}
	}
	if (begun)
	{
		AutoUpgrade_Session(client, false);
	}
	if (count == 0)
	{
		return;
	}
	int left = GetEntProp(client, Prop_Send, "m_nCurrency");
	Titan_PrintToChat(client, "Auto-upgrade bought %s for $%d ($%d left).", bought, start - left, left);
}

static void AutoUpgrade_Session(int client, bool begin)
{
	KeyValues kv;
	if (begin)
	{
		kv = new KeyValues("MvM_UpgradesBegin");
	}
	else
	{
		kv = new KeyValues("MvM_UpgradesDone");
		kv.SetNum("num_upgrades", 0);
	}
	FakeClientCommandKeyValues(client, kv);
	delete kv;
}

/** True when TF2 took the cash: a buy it turns down leaves the cash where it was. */
static bool AutoUpgrade_BuyOne(int client, int slot, int index, int cash)
{
	KeyValues kv = new KeyValues("MVM_Upgrade");
	kv.JumpToKey("upgrade", true);
	kv.SetNum("itemslot", slot);
	kv.SetNum("upgrade", index);
	kv.SetNum("count", 1);
	kv.Rewind();
	FakeClientCommandKeyValues(client, kv);
	delete kv;
	return GetEntProp(client, Prop_Send, "m_nCurrency") < cash;
}

/** Per list, class, item slot, the weapon in it, and upgrade. */
static void AutoUpgrade_RefusedKey(int client, int slot, int index, char[] key, int size)
{
	int item = -1;
	if (slot >= 0 && slot <= 2)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon != -1)
		{
			item = GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex");
		}
	}
	FormatEx(key, size, "%d:%d:%d:%d:%d", g_iAutoListGen, view_as<int>(TF2_GetPlayerClass(client)), slot, item, index);
}

static bool AutoUpgrade_IsRefused(int client, int slot, int index)
{
	if (s_hAutoRefused[client] == null)
	{
		return false;
	}
	char key[48];
	AutoUpgrade_RefusedKey(client, slot, index, key, sizeof(key));
	return s_hAutoRefused[client].ContainsKey(key);
}

static void AutoUpgrade_SetRefused(int client, int slot, int index)
{
	if (s_hAutoRefused[client] == null)
	{
		s_hAutoRefused[client] = new StringMap();
	}
	char key[48];
	AutoUpgrade_RefusedKey(client, slot, index, key, sizeof(key));
	s_hAutoRefused[client].SetValue(key, true);
}
