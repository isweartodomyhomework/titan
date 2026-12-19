// titan-consumables: the 8 consumable slots (legacy Command_Consumable,
// Item_Comsumable and the gating of T_Item_Comsumable). Slots are read from
// the items `loadout` snapshot section, counts from `inventory.consumables`.
//
// #41: !c never waits on the backend. The count is the snapshot (loaded on
// connect, refreshed by the revs bridge when the site changes it) minus the
// units this server spent that the snapshot does not show yet. A use is
// queued in the durable outbox (its event id is the idempotency key) and its
// effect runs in the same frame; a refusal gives the unit back to the count.
// Server-side consumables (chests, eggs, Golden Key, quest alter, Party Pack,
// Contract Booster) still wait for the result, which carries their grants.

char g_sSlotRef[MAXPLAYERS + 1][CONS_SLOTS][CONS_REF_LEN];
char g_sSlotName[MAXPLAYERS + 1][CONS_SLOTS][96];
char g_sSlotQuality[MAXPLAYERS + 1][CONS_SLOTS][24];
char g_sSlotFunction[MAXPLAYERS + 1][CONS_SLOTS][48];

enum struct ConsumePending
{
	int userid;
	int slot;          // 1..8
	int target;        // reanimate target userid (0 = none)
	char session[80];
	char itemRef[CONS_REF_LEN];
	char func[48];
	char name[96];
	char quality[24];
	char choice[PLATFORM_MAX_PATH]; // the Map Ballot's map ("" = none)
	int state;         // CONSUME_* below
	float queuedAt;    // GetEngineTime() of the emit (titan-perf.log)
}

#define CONSUME_WAIT      0 // effect runs on the result (server-side items, or lost on a reload)
#define CONSUME_APPLIED   1 // effect ran when it was queued
#define CONSUME_REFUNDING 2 // the effect could not run: store.consume.undelivered was queued

#define CONSUME_WAIT_LOCK 60.0 // TitanEmit_Immediate deadline: a lost result never locks for longer

StringMap g_Pending;   // eventId → ConsumePending
StringMap g_Spent[MAXPLAYERS + 1];    // itemRef → units queued here that the snapshot still counts
StringMap g_Settled[MAXPLAYERS + 1];  // itemRef → of those, applied by the server (gone at the next inventory refresh)
float g_flWaitUntil[MAXPLAYERS + 1];  // a server-side consume of this player awaits its result (#804 pending lock)

void Slots_Init()
{
	g_Pending = new StringMap();
	for (int i = 1; i <= MAXPLAYERS; i++)
	{
		g_Spent[i] = new StringMap();
		g_Settled[i] = new StringMap();
	}
	RegConsoleCmd("sm_c", Command_Consumable, "Use a consumable: sm_c [1-8]");
	RegConsoleCmd("sm_con", Command_Consumable, "Use a consumable: sm_c [1-8]");
	RegConsoleCmd("sm_cons", Command_Consumable, "Use a consumable: sm_c [1-8]");
	RegConsoleCmd("sm_consum", Command_Consumable, "Use a consumable: sm_c [1-8]");
	RegConsoleCmd("sm_consume", Command_Consumable, "Use a consumable: sm_c [1-8]");
	RegConsoleCmd("sm_consumable", Command_Consumable, "Use a consumable: sm_c [1-8]");
}

void Slots_ResetClient(int client)
{
	for (int i = 0; i < CONS_SLOTS; i++)
	{
		g_sSlotRef[client][i][0] = '\0';
	}
	g_Spent[client].Clear();
	g_Settled[client].Clear();
	g_flWaitUntil[client] = 0.0;
}

/** A unit of `itemRef` was queued (+1) or given back by a refusal (-1). */
void Slots_AddSpent(int client, const char[] itemRef, int units)
{
	int spent = 0;
	g_Spent[client].GetValue(itemRef, spent);
	spent += units;
	if (spent > 0)
	{
		g_Spent[client].SetValue(itemRef, spent);
	}
	else
	{
		g_Spent[client].Remove(itemRef);
	}
}

/** The server applied a queued unit: the next inventory refresh shows it. */
void Slots_Settle(int client, const char[] itemRef)
{
	int settled = 0;
	g_Settled[client].GetValue(itemRef, settled);
	g_Settled[client].SetValue(itemRef, settled + 1);
}

/** A fresh `inventory` section arrived: the applied units are in it now. */
void Slots_OnInventory(int client)
{
	if (g_Settled[client].Size == 0)
	{
		return;
	}
	StringMapSnapshot keys = g_Settled[client].Snapshot();
	char itemRef[CONS_REF_LEN];
	int settled;
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, itemRef, sizeof(itemRef));
		settled = 0;
		g_Settled[client].GetValue(itemRef, settled);
		Slots_AddSpent(client, itemRef, -settled);
	}
	delete keys;
	g_Settled[client].Clear();
}

/** The final result of this player's server-side consume arrived (or the player left). */
void Slots_ClearWait(int client)
{
	g_flWaitUntil[client] = 0.0;
}

/** Cache the equipped consumables of a player (on load and on loadout/inventory updates). */
void Slots_Load(int client)
{
	if (!g_bApi || !Cons_IsHuman(client))
	{
		return;
	}
	char fmt[96], base[96], path[128];
	g_cvSlotPath.GetString(fmt, sizeof(fmt));
	for (int i = 0; i < CONS_SLOTS; i++)
	{
		Format(base, sizeof(base), fmt, i + 1);
		Format(path, sizeof(path), "%s.itemRef", base);
		if (!TitanAPI_GetString(client, path, g_sSlotRef[client][i], sizeof(g_sSlotRef[][])))
		{
			g_sSlotRef[client][i][0] = '\0';
			continue;
		}
		Format(path, sizeof(path), "%s.name", base);
		TitanAPI_GetString(client, path, g_sSlotName[client][i], sizeof(g_sSlotName[][]));
		Format(path, sizeof(path), "%s.quality", base);
		TitanAPI_GetString(client, path, g_sSlotQuality[client][i], sizeof(g_sSlotQuality[][]));
		Format(path, sizeof(path), "%s.function", base);
		TitanAPI_GetString(client, path, g_sSlotFunction[client][i], sizeof(g_sSlotFunction[][]));
	}
}

/** Units owned of the item in a slot: the snapshot minus the units spent here that it does not show yet. */
static int Slots_Count(int client, int index)
{
	char path[64];
	Format(path, sizeof(path), "inventory.consumables.%s", g_sSlotRef[client][index]);
	int count = 0, spent = 0;
	TitanAPI_GetInt(client, path, count);
	g_Spent[client].GetValue(g_sSlotRef[client][index], spent);
	return count - spent;
}

public Action Command_Consumable(int client, int args)
{
	if (!Cons_IsHuman(client))
	{
		return Plugin_Handled;
	}
	if (args > 0)
	{
		char arg[16];
		GetCmdArgString(arg, sizeof(arg));
		TrimString(arg);
		int slot = StringToInt(arg);
		if (slot >= 1 && slot <= CONS_SLOTS && strlen(arg) == 1)
		{
			Slots_Use(client, slot);
		}
		else
		{
			Titan_PrintToChat(client, "Please use a number from 1 to 8 to indicate the consumable slot you want to use.");
		}
		return Plugin_Handled;
	}
	Panel panel = new Panel();
	char line[160];
	bool alive = IsPlayerAlive(client);
	for (int i = 0; i < CONS_SLOTS; i++)
	{
		if (g_sSlotRef[client][i][0] == '\0')
		{
			panel.DrawItem("", ITEMDRAW_DISABLED);
			continue;
		}
		Format(line, sizeof(line), "%s %s", g_sSlotQuality[client][i], g_sSlotName[client][i]);
		Titan_RemoveHexColors(line, sizeof(line));
		bool reanimate = StrEqual(g_sSlotFunction[client][i], "Item_Reanimate");
		panel.DrawItem(line, alive || reanimate ? ITEMDRAW_DEFAULT : ITEMDRAW_DISABLED);
	}
	panel.DrawItem(" ", ITEMDRAW_NOTEXT);
	panel.DrawItem("Consumables: Cancel", ITEMDRAW_CONTROL);
	panel.Send(client, Slots_PanelHandler, 5);
	delete panel;
	return Plugin_Handled;
}

public int Slots_PanelHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select && param >= 1 && param <= CONS_SLOTS)
	{
		Slots_Use(client, param);
	}
	return 0;
}

static bool Slots_IsAoe(const char[] fn)
{
	return Aoe_IndexOf(fn) != -1;
}

/** Consumables that spawn entities (they need edict room; the rest never do, #39). */
bool Slots_Spawns(const char[] fn)
{
	return Slots_IsAoe(fn) || StrEqual(fn, "Item_MerasmusEgg") || StrEqual(fn, "Item_MonoculusEgg")
		|| StrEqual(fn, "Item_SkeletonHordeEgg") || StrEqual(fn, "Item_HorsemannEgg") || StrEqual(fn, "Item_Pinata")
		|| StrEqual(fn, "Item_MedalShower") || StrEqual(fn, "Item_GlowingDust");
}

/**
 * Legacy gating of T_Item_Comsumable, in the legacy order. Every refusal tells
 * the player why and is logged (#39); "rule" = a game rule, "fault" = ours.
 */
static bool Slots_CheckUsable(int client, const char[] fn)
{
	bool boss = Gamemode_IsBossMode();
	bool reanimate = StrEqual(fn, "Item_Reanimate");
	bool alive = IsPlayerAlive(client);
	if (boss && reanimate && Reanimate_TeamLimitReached())
	{
		Cons_Refuse(client, fn, false, "team_cap", "The team has reached the reanimator limit this round.");
	}
	else if (boss && StrEqual(fn, "Item_PocketRTD"))
	{
		Cons_Refuse(client, fn, false, "mode", "You cannot use this item here.");
	}
	else if (boss && reanimate && Reanimate_UsedThisRound(client))
	{
		Cons_Refuse(client, fn, false, "once_per_round", "You can only use this item once per round.");
	}
	else if (boss && Reanimate_IsPending(client))
	{
		Cons_Refuse(client, fn, false, "reanimation_pending", "You have a pending reanimation.");
	}
	else if (alive && reanimate)
	{
		Cons_Refuse(client, fn, false, "alive", "You cannot use this item while alive.");
	}
	else if (Gamemode_IsJailbreak())
	{
		Cons_Refuse(client, fn, false, "mode", "You cannot use this item here.");
	}
	else if (Slots_IsAoe(fn) && !alive)
	{
		Cons_Refuse(client, fn, false, "dead", "You cannot use this item while dead.");
	}
	else if (Slots_IsAoe(fn) && Aoe_IsActive(client, fn))
	{
		Cons_Refuse(client, fn, false, "active", "You cannot spawn another one until your previous one wears off.");
	}
	else if (StrEqual(fn, "Item_SpaceWarp") && (Gamemode_IsFF2() || Gamemode_IsVSH()) && TF2_GetClientTeam(client) == TFTeam_Blue)
	{
		Cons_Refuse(client, fn, false, "boss", "You cannot use this item as a boss.");
	}
	else if (StrEqual(fn, "Item_SpaceWarp") && Player_IsTeleporting(client))
	{
		Cons_Refuse(client, fn, false, "teleporting", "You are already phasing away..");
	}
	else if (StrEqual(fn, "Item_SpaceWarp") && alive && GetEntPropEnt(client, Prop_Send, "m_hGroundEntity") == -1)
	{
		Cons_Refuse(client, fn, false, "airborne", "You must be on the ground to use this.");
	}
	else if (StrEqual(fn, "Item_SpaceWarp") && !alive)
	{
		Cons_Refuse(client, fn, false, "dead", "You must be alive to use this.");
	}
	else if (Slots_Spawns(fn) && !Cons_CanSpawnEntity(client))
	{
		// told and logged by the entity-limit check (Slots_Use already tried to make room)
	}
	else if (!Gamemode_IsDodgeball() && !Gamemode_IsRoundActive())
	{
		Cons_Refuse(client, fn, false, "round_not_running", "You cannot use consumables while a round is not running.");
	}
	else if (Slots_BridgeMissing(fn))
	{
		Cons_Refuse(client, fn, true, "bridge_missing", "This item needs a game mode plugin that is not running on this server right now. The item was not consumed.");
		LogError("%s cannot be used: its bridge plugin is not loaded on this server", fn);
	}
	else if (!Results_IsKnownFunction(fn))
	{
		Cons_Refuse(client, fn, true, "unknown_item", "This server does not know this item yet (it needs a plugin update). The item was not consumed.");
		LogError("%s cannot be used: titan-consumables does not know this function", fn);
	}
	else if (!Slots_ModeAllows(fn))
	{
		Cons_Refuse(client, fn, false, "mode", "This item is not meant to be used here. The item was not consumed.");
	}
	else if ((StrEqual(fn, "Item_Nuke") || StrEqual(fn, "Item_DudNuke")) && Nuke_CooldownLeft() > 0)
	{
		Nuke_PrintCooldown(client);
		Cons_Log(client, fn, "refuse kind=rule reason=cooldown");
	}
	else if (StrEqual(fn, "Item_ThanosSnap") && World_SnapUsed())
	{
		Cons_Refuse(client, fn, false, "snap_used", "Thanos Snap was already used on this map. The item was not consumed.");
	}
	else if (Slots_CheckBatch(client, fn))
	{
		return true;
	}
	else
	{
		Cons_Log(client, fn, "refuse kind=rule reason=item_rule"); // the item's own check told the player
	}
	return false;
}

/** The item belongs to this game mode but the plugin that delivers it is not loaded. */
static bool Slots_BridgeMissing(const char[] fn)
{
	if (StrEqual(fn, "Item_Saxxy"))
	{
		return !g_bAttrib; // tf2attributes delivers it
	}
	if (StrEqual(fn, "Item_TheDesigner"))
	{
		return !g_bChat; // titan-chat delivers it
	}
	// An unset titan_consumables_ssfss_command means the item is not offered on this
	// server (a rule refusal by Slots_ModeAllows), not a missing plugin.
	char command[64];
	if (!Bridge_Command(fn, command, sizeof(command)) || Bridge_Available(fn))
	{
		return false;
	}
	if (StrEqual(fn, "Item_Slender_SpecialRound") || StrEqual(fn, "Item_DrTrager")
		|| StrEqual(fn, "Item_EscapeTicket") || StrEqual(fn, "Item_EntryTicket"))
	{
		return Gamemode_IsSF2();
	}
	if (StrEqual(fn, "Item_QueueCutter"))
	{
		return Gamemode_IsVSH() || Gamemode_IsFF2();
	}
	if (StrEqual(fn, "Item_JuggernautDisc"))
	{
		return Gamemode_IsDodgeball();
	}
	return StrEqual(fn, "Item_SSfSS") || StrEqual(fn, "Item_PocketRTD");
}

/** The refusals of the #930 and #935 batches (each prints why; the item is not spent). */
static bool Slots_CheckBatch(int client, const char[] fn)
{
	if (StrEqual(fn, "Item_EncoreTicket"))
	{
		return Encore_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_MapBallot"))
	{
		return Ballot_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_HorsemannEgg"))
	{
		return Horsemann_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_PartyPopper"))
	{
		return Party_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_Deflator"))
	{
		return Deflator_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_WeatherMachine"))
	{
		return Weather_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_MedalShower"))
	{
		return Medal_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_Pinata"))
	{
		return Pinata_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_ChatMegaphone"))
	{
		return Megaphone_CheckUsable(client);
	}
	if (StrEqual(fn, "Item_HotPotato"))
	{
		return Potato_CheckUsable(client);
	}
	// Item_DudNuke: the shared nuke cooldown is checked above. Item_PartyPack and
	// Item_ContractBooster are refused by the server (Results_ShowFailure).
	return true;
}

/** The menu of a slot was answered: the slot still holds `fn`, owned, and usable now. */
bool Slots_StillUsable(int client, int slot, const char[] fn)
{
	if (slot < 1 || slot > CONS_SLOTS || !Cons_IsHuman(client))
	{
		return false;
	}
	int index = slot - 1;
	if (!StrEqual(g_sSlotFunction[client][index], fn) || Slots_Count(client, index) <= 0)
	{
		Cons_Refuse(client, fn, false, "slot_changed", "You no longer have this item in that slot.");
		return false;
	}
	return Slots_CheckUsable(client, fn);
}

/** Per-item game mode rules of the legacy dispatcher (and items this server can deliver). */
static bool Slots_ModeAllows(const char[] fn)
{
	if (StrEqual(fn, "Item_Slender_SpecialRound") || StrEqual(fn, "Item_DrTrager")
		|| StrEqual(fn, "Item_EscapeTicket") || StrEqual(fn, "Item_EntryTicket"))
	{
		return Gamemode_IsSF2() && Bridge_Available(fn);
	}
	if (StrEqual(fn, "Item_QueueCutter"))
	{
		return (Gamemode_IsVSH() || Gamemode_IsFF2()) && Bridge_Available(fn);
	}
	if (StrEqual(fn, "Item_JuggernautDisc"))
	{
		return Gamemode_IsDodgeball() && Bridge_Available(fn);
	}
	if (StrEqual(fn, "Item_Nuke") || StrEqual(fn, "Item_MerasmusEgg") || StrEqual(fn, "Item_MonoculusEgg")
		|| StrEqual(fn, "Item_SkeletonHordeEgg"))
	{
		return Gamemode_IsNormalMode() || Gamemode_IsMvM();
	}
	if (StrEqual(fn, "Item_ThanosSnap"))
	{
		return Gamemode_IsNormalMode() && !Gamemode_IsMvM();
	}
	if (StrEqual(fn, "Item_MapBallot") || StrEqual(fn, "Item_HorsemannEgg") || StrEqual(fn, "Item_PartyPopper")
		|| StrEqual(fn, "Item_Deflator") || StrEqual(fn, "Item_DudNuke") || StrEqual(fn, "Item_WeatherMachine")
		|| StrEqual(fn, "Item_PartyPack") || StrEqual(fn, "Item_ContractBooster") || StrEqual(fn, "Item_MedalShower")
		|| StrEqual(fn, "Item_Pinata") || StrEqual(fn, "Item_ChatMegaphone") || StrEqual(fn, "Item_HotPotato"))
	{
		// shared-cheat rules (#930, #935): not in MvM, Attack on Teufort or Dodgeball
		return Gamemode_SharedCheatRules();
	}
	if (StrEqual(fn, "Item_SSfSS") || StrEqual(fn, "Item_PocketRTD"))
	{
		return Bridge_Available(fn);
	}
	if (StrEqual(fn, "Item_AbyssBreak"))
	{
		return Gamemode_IsMvM(); // it stuns robots only
	}
	if (StrEqual(fn, "Item_Saxxy"))
	{
		return g_bAttrib;
	}
	if (StrEqual(fn, "Item_TheDesigner"))
	{
		return g_bChat;
	}
	return Results_IsKnownFunction(fn);
}

/** Use the consumable in `slot` (1..8): gate locally, then emit `store.consume`. */
void Slots_Use(int client, int slot, bool roomRetried = false)
{
	int index = slot - 1;
	if (g_sSlotRef[client][index][0] == '\0')
	{
		Cons_Refuse(client, "", false, "empty_slot", "You do not have any items equipped in this slot.");
		return;
	}
	if (Slots_Count(client, index) <= 0)
	{
		Cons_Refuse(client, g_sSlotFunction[client][index], false, "none_left", "You do not have any %ss.", g_sSlotName[client][index]);
		return;
	}
	if (!roomRetried && Slots_Spawns(g_sSlotFunction[client][index]) && !Cons_HasRoom())
	{
		// Near the edict limit: clear clutter, then try once more when the engine can reuse the edicts (#39).
		int freed = Cons_FreeRoom();
		char what[48];
		Format(what, sizeof(what), "room freed=%d", freed);
		Cons_Log(client, g_sSlotFunction[client][index], what);
		if (freed > 0)
		{
			Titan_PrintPlain(client, "Making room on the server for your item...");
			CreateTimer(1.1, Timer_SlotsRoomRetry, (GetClientUserId(client) << 4) | slot, TIMER_FLAG_NO_MAPCHANGE);
			return;
		}
	}
	if (!Slots_CheckUsable(client, g_sSlotFunction[client][index]))
	{
		return;
	}
	if (StrEqual(g_sSlotFunction[client][index], "Item_Reanimate"))
	{
		Reanimate_ChooseTarget(client, slot);
		return;
	}
	if (StrEqual(g_sSlotFunction[client][index], "Item_MapBallot"))
	{
		Ballot_Choose(client, slot);
		return;
	}
	Slots_Emit(client, slot, 0);
}

/**
 * Queue `store.consume` (durable outbox; the event id is the idempotency key)
 * and run the effect now. Server-side items wait for their result.
 *
 * Client-side items are queued without a deadline and without FailIfOffline:
 * the effect already ran from the cache, so the spend must land even when the
 * API link drops for a while (#39 cause 1). Only server-side items, where the
 * player waits for the backend's roll, still need the API online.
 */
void Slots_Emit(int client, int slot, int targetUserId, const char[] choice = "")
{
	float startedAt = GetEngineTime();
	int index = slot - 1;
	if (!g_bApi)
	{
		Cons_Refuse(client, g_sSlotFunction[client][index], true, "api_missing", "Items cannot be used on this server right now (its service plugin is not running). The item was not consumed.");
		LogError("titan-api is not loaded; consumables are disabled.");
		return;
	}
	bool serverSide = Results_IsServerSide(g_sSlotFunction[client][index]);
	if (serverSide && !TitanAPI_IsOnline())
	{
		Cons_Refuse(client, g_sSlotFunction[client][index], true, "offline", "This item is opened by the titan.tf service, which this server cannot reach right now. The item was not consumed; try again in a minute.");
		return;
	}
	if (serverSide && g_flWaitUntil[client] > startedAt)
	{
		Cons_Refuse(client, g_sSlotFunction[client][index], false, "busy", "Your last item is still being opened. Try again in a moment.");
		return;
	}
	JSONObject payload = new JSONObject();
	payload.SetString("itemRef", g_sSlotRef[client][index]);
	payload.SetInt("slot", slot);
	char eventId[80];
	TitanEmitFlags flags = serverSide ? TITAN_EV_STORE_CONSUME_FLAGS : TitanEmit_Default;
	bool queued = TitanAPI_EmitEx(client, TITAN_EV_STORE_CONSUME, payload, flags, eventId, sizeof(eventId));
	delete payload;
	if (!queued)
	{
		Cons_Refuse(client, g_sSlotFunction[client][index], true, "queue_failed", "The item could not be queued (the server's event queue is full or offline). The item was not consumed; try again in a minute.");
		return;
	}
	if (!serverSide)
	{
		// Send within about a second instead of the 5 s debounce, keeping the normal lifetime.
		TitanAPI_RequestFlush();
	}
	if (serverSide)
	{
		Cons_Log(client, g_sSlotFunction[client][index], "use path=wait");
	}
	else if (TitanAPI_IsOnline())
	{
		Cons_Log(client, g_sSlotFunction[client][index], "use path=cache");
	}
	else
	{
		Cons_Log(client, g_sSlotFunction[client][index], "use path=cache offline=1");
	}
	ConsumePending pending;
	pending.userid = GetClientUserId(client);
	pending.slot = slot;
	pending.target = targetUserId;
	TitanAPI_GetSessionId(client, pending.session, sizeof(pending.session));
	strcopy(pending.itemRef, sizeof(pending.itemRef), g_sSlotRef[client][index]);
	strcopy(pending.func, sizeof(pending.func), g_sSlotFunction[client][index]);
	strcopy(pending.name, sizeof(pending.name), g_sSlotName[client][index]);
	strcopy(pending.quality, sizeof(pending.quality), g_sSlotQuality[client][index]);
	strcopy(pending.choice, sizeof(pending.choice), choice);
	pending.queuedAt = startedAt;
	pending.state = CONSUME_WAIT;
	Slots_AddSpent(client, pending.itemRef, 1);
	if (serverSide)
	{
		g_flWaitUntil[client] = startedAt + CONSUME_WAIT_LOCK;
	}
	else
	{
		pending.state = Results_ApplyNow(client, pending, eventId) ? CONSUME_APPLIED : CONSUME_REFUNDING;
		TitanPerf_Log("c", "cache", startedAt);
	}
	g_Pending.SetArray(eventId, pending, sizeof(pending));
}

public Action Timer_SlotsRoomRetry(Handle timer, int data)
{
	int client = GetClientOfUserId(data >> 4);
	if (Cons_IsHuman(client))
	{
		Slots_Use(client, data & 15, true);
	}
	return Plugin_Stop;
}
