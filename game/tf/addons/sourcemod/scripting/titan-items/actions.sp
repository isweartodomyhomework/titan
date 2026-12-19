// titan-items: item actions as game events (legacy titan/item/inventory/
// {delete,favourite,sell,equip,unequip}.sp, titan/item/loadout/function.sp).
// Every action is an `items.*` event through titan-api; its outcome arrives in
// TitanAPI_OnEventResult (persistent forward).
//
// Equip, unequip, random slots, unequip-all and favourite are answered at the
// press (#41): the loadout slot is written locally (TitanAPI_PatchLocal, the
// refreshed `loadout` section replaces it), the cached backpack rows are
// edited and the legacy confirmation shows at once. The event goes out behind;
// a refusal rolls the local change back and says why. Delete and sell move
// value and still wait for the server.

/** Actions answered at the press whose result has not arrived (oldest dropped first). */
#define ACTIONS_MAX_PENDING 64

enum struct PendingAction
{
	char eventId[80];
	int userId;
	char type[32];
	float pressedAt;
	/** The item of the inspect panel at the press. */
	char inventoryId[ITEM_ID_LEN];
	char itemRef[ITEM_ID_LEN];
	char selectedSlot[SLOT_KEY_LEN];
	bool favourite;
	/** The loadout slot written locally ("" = none) and what it held before. */
	char slot[SLOT_KEY_LEN];
	bool prevRandom;
	char prevName[ITEM_NAME_LEN];
	char prevQuality[32];
	char prevRef[ITEM_ID_LEN];
	char prevFn[ITEM_FN_LEN];
	char prevType[ITEM_TYPE_LEN];
}

static ArrayList s_Pending;

static bool Actions_Emit(int client, const char[] type, JSONObject payload, TitanEmitFlags flags)
{
	bool ok = g_bApi && TitanAPI_Emit(client, type, payload, flags);
	delete payload;
	if (!ok)
	{
		Items_Unavailable(client);
		return false;
	}
	// A player is looking at a menu: do not wait for the 5 s batch timer.
	TitanAPI_FlushNow();
	return true;
}

/** The press, before any local change: the selected item and what `slot` holds. */
static void Actions_Remember(int client, PendingAction act, const char[] slot)
{
	act.pressedAt = GetEngineTime();
	strcopy(act.inventoryId, sizeof(act.inventoryId), g_Selected[client].inventoryId);
	strcopy(act.itemRef, sizeof(act.itemRef), g_Selected[client].itemRef);
	strcopy(act.selectedSlot, sizeof(act.selectedSlot), g_Selected[client].equippedSlot);
	act.favourite = g_Selected[client].favourite;
	strcopy(act.slot, sizeof(act.slot), slot);
	SlotContent before;
	Slots_Read(client, slot, before);
	act.prevRandom = before.random;
	strcopy(act.prevName, sizeof(act.prevName), before.name);
	strcopy(act.prevQuality, sizeof(act.prevQuality), before.quality);
	strcopy(act.prevRef, sizeof(act.prevRef), before.itemRef);
	strcopy(act.prevFn, sizeof(act.prevFn), before.itemFn);
	strcopy(act.prevType, sizeof(act.prevType), before.type);
}

/** Emit an action that is shown at once: nobody waits, its result is matched by event id. */
static bool Actions_EmitPending(int client, const char[] type, JSONObject payload, TitanEmitFlags flags, PendingAction act)
{
	bool ok = g_bApi && TitanAPI_EmitEx(client, type, payload, flags, act.eventId, sizeof(act.eventId));
	delete payload;
	if (!ok)
	{
		Items_Unavailable(client);
		return false;
	}
	// Applied soon, so the refreshed section reaches the other plugins soon.
	TitanAPI_FlushNow();
	act.userId = GetClientUserId(client);
	strcopy(act.type, sizeof(act.type), type);
	if (s_Pending == null)
	{
		s_Pending = new ArrayList(sizeof(PendingAction));
	}
	if (s_Pending.Length >= ACTIONS_MAX_PENDING)
	{
		s_Pending.Erase(0);
	}
	s_Pending.PushArray(act);
	return true;
}

/** Remove and return the pending action of a result; false when the result is of no press here. */
static bool Actions_TakePending(const char[] eventId, PendingAction act)
{
	if (s_Pending == null || eventId[0] == '\0')
	{
		return false;
	}
	for (int i = 0; i < s_Pending.Length; i++)
	{
		s_Pending.GetArray(i, act);
		if (StrEqual(act.eventId, eventId))
		{
			s_Pending.Erase(i);
			return true;
		}
	}
	return false;
}

/** The function a slot shows: text items need the owner's effective text (the detail has it). */
static void Actions_SlotFunction(int client, const char[] slot, char[] out, int maxlen)
{
	if (Slots_IsTextSlot(slot) && !g_Selected[client].detailed)
	{
		out[0] = '\0'; // nothing shows until the server's text arrives
		return;
	}
	strcopy(out, maxlen, g_Selected[client].itemFn);
}

/** An item left a slot: the backpack's ✔ goes unless another slot still holds it. */
static void Actions_Unmark(int client, const char[] itemRef)
{
	if (itemRef[0] != '\0' && !Slots_HoldsRef(client, itemRef))
	{
		InvCache_Edit(client, Edit_Equipped, itemRef, false);
	}
}

/** Legacy equip confirmation. */
static void Actions_EquipText(const char[] itemType, const char[] quality, const char[] name, char[] text, int maxlen)
{
	if (StrContains(itemType, "Emote") != -1)
	{
		Format(text, maxlen, "Equipped %s %s.\nWhile equipped, type /emote to access\nyour emotes.", quality, name);
	}
	else if (StrContains(itemType, "Battle Call") != -1)
	{
		Format(text, maxlen, "Equipped %s %s.\nWhile equipped, type /bc to access\nyour battle cries.", quality, name);
	}
	else if (StrContains(itemType, "Consumable") != -1)
	{
		Format(text, maxlen, "Equipped %s %s.\nWhile equipped, type /consumable to activate\nyour consumable.", quality, name);
	}
	else
	{
		Format(text, maxlen, "Equipped %s %s.", quality, name);
	}
	Titan_RemoveHexColors(text, maxlen);
}

bool Actions_Delete(int client)
{
	JSONObject p = new JSONObject();
	p.SetString("inventoryId", g_Selected[client].inventoryId);
	return Actions_Emit(client, TITAN_EV_ITEMS_DELETE, p, TITAN_EV_ITEMS_DELETE_FLAGS);
}

/** Favourite toggles at once; the panel is redrawn with the new state. */
bool Actions_Favourite(int client)
{
	PendingAction act;
	Actions_Remember(client, act, "");
	bool favourite = !g_Selected[client].favourite;
	JSONObject p = new JSONObject();
	p.SetString("inventoryId", g_Selected[client].inventoryId);
	p.SetBool("favourite", favourite);
	if (!Actions_EmitPending(client, TITAN_EV_ITEMS_FAVOURITE, p, TITAN_EV_ITEMS_FAVOURITE_FLAGS, act))
	{
		return false;
	}
	g_Selected[client].favourite = favourite;
	InvCache_Edit(client, Edit_Favourite, g_Selected[client].inventoryId, favourite);
	Items_Hud(client, false, favourite ? "Item Favourited." : "Item Unfavourited.");
	PrintToChat(client, "%s Item %s.", CHAT_TAG, favourite ? "favourited" : "unfavourited");
	Inspect_Panel(client);
	return true;
}

bool Actions_Sell(int client)
{
	JSONObject p = new JSONObject();
	p.SetString("inventoryId", g_Selected[client].inventoryId);
	p.SetInt("expectedPayoutCents", g_Selected[client].sellPriceCents);
	return Actions_Emit(client, TITAN_EV_ITEMS_SELL, p, TITAN_EV_ITEMS_SELL_FLAGS);
}

/**
 * Equip the selected item (into the loadout slot being filled, if any). The
 * slot is written at once when it is known: the one being filled, or the only
 * slot of the type. Otherwise the server picks it and the result writes it.
 */
bool Actions_Equip(int client)
{
	char slot[SLOT_KEY_LEN];
	if (g_Menu[client].region[0] != '\0')
	{
		strcopy(slot, sizeof(slot), g_Menu[client].region);
	}
	else
	{
		Slots_SingleSlotOf(g_Selected[client].type, slot, sizeof(slot));
	}
	PendingAction act;
	Actions_Remember(client, act, slot);
	JSONObject p = new JSONObject();
	p.SetString("inventoryId", g_Selected[client].inventoryId);
	if (g_Menu[client].region[0] != '\0')
	{
		p.SetString("slot", g_Menu[client].region);
	}
	if (!Actions_EmitPending(client, TITAN_EV_ITEMS_EQUIP, p, TITAN_EV_ITEMS_EQUIP_FLAGS, act))
	{
		return false;
	}
	if (slot[0] != '\0')
	{
		char itemFn[ITEM_FN_LEN];
		Actions_SlotFunction(client, slot, itemFn, sizeof(itemFn));
		Slots_Patch(client, slot, false, g_Selected[client].name, g_Selected[client].quality,
			g_Selected[client].itemRef, itemFn, g_Selected[client].type);
		Actions_Unmark(client, act.prevRef);
		strcopy(g_Selected[client].equippedSlot, sizeof(g_Selected[].equippedSlot), slot);
	}
	InvCache_Edit(client, Edit_Equipped, g_Selected[client].itemRef, true, slot);

	char text[256];
	Actions_EquipText(g_Selected[client].type, g_Selected[client].quality, g_Selected[client].name, text, sizeof(text));
	Actions_Flash(client, text, 2);
	Actions_ReopenLater(client, 2.0);
	TitanPerf_Log("equip", "cache", act.pressedAt);
	return true;
}

/** Set the loadout slot being filled to "random from favourites" (rolled by the server). */
bool Actions_EquipRandom(int client)
{
	if (g_Menu[client].region[0] == '\0')
	{
		return false;
	}
	PendingAction act;
	Actions_Remember(client, act, g_Menu[client].region);
	// No item of the backpack goes in: a refusal must not touch the selected one.
	act.inventoryId[0] = '\0';
	act.itemRef[0] = '\0';
	JSONObject p = new JSONObject();
	p.SetBool("random", true);
	p.SetString("slot", g_Menu[client].region);
	if (!Actions_EmitPending(client, TITAN_EV_ITEMS_EQUIP, p, TITAN_EV_ITEMS_EQUIP_FLAGS, act))
	{
		return false;
	}
	Slots_Patch(client, act.slot, true, "", "", "", "", ""); // "[↻]" until the roll arrives
	Actions_Unmark(client, act.prevRef);
	Actions_Flash(client, "Equipped Random Item.", 2);
	Actions_ReopenLater(client, 2.0);
	TitanPerf_Log("equip", "cache", act.pressedAt);
	return true;
}

bool Actions_Unequip(int client, const char[] slot)
{
	PendingAction act;
	Actions_Remember(client, act, slot);
	JSONObject p = new JSONObject();
	p.SetString("slot", slot);
	if (!Actions_EmitPending(client, TITAN_EV_ITEMS_UNEQUIP, p, TITAN_EV_ITEMS_UNEQUIP_FLAGS, act))
	{
		return false;
	}
	if (slot[0] != '\0')
	{
		Slots_Patch(client, slot, false, "", "", "", "", "");
	}
	Actions_Unmark(client, act.prevRef[0] != '\0' ? act.prevRef : g_Selected[client].itemRef);
	if (StrEqual(g_Selected[client].equippedSlot, slot))
	{
		g_Selected[client].equippedSlot[0] = '\0';
	}
	char text[256];
	Format(text, sizeof(text), "Unequipped %s %s.", g_Selected[client].quality, g_Selected[client].name);
	Titan_RemoveHexColors(text, sizeof(text));
	Actions_Flash(client, text, 1);
	Actions_ReopenLater(client, 0.7);
	TitanPerf_Log("equip", "cache", act.pressedAt);
	return true;
}

/** Empty every slot of the active preset; the loadout panel shows it at once. */
bool Actions_UnequipAll(int client)
{
	PendingAction act;
	Actions_Remember(client, act, "");
	JSONObject p = new JSONObject();
	p.SetInt("preset", g_iPreset[client]);
	if (!Actions_EmitPending(client, TITAN_EV_ITEMS_UNEQUIP_ALL, p, TITAN_EV_ITEMS_UNEQUIP_ALL_FLAGS, act))
	{
		return false;
	}
	Slots_ClearAll(client);
	InvCache_Edit(client, Edit_UnequipAll, "");
	g_Selected[client].equippedSlot[0] = '\0';
	PrintToChat(client, "%s Unequipped all loadout slots for this preset.", CHAT_TAG);
	Loadout_Menu(client);
	TitanPerf_Log("loadout", "cache", act.pressedAt);
	return true;
}

bool Actions_SetPreset(int client, int preset)
{
	JSONObject p = new JSONObject();
	p.SetInt("preset", preset);
	g_Menu[client].waitSince = GetEngineTime();
	return Actions_Emit(client, TITAN_EV_ITEMS_PRESET_SET, p, TITAN_EV_ITEMS_PRESET_SET_FLAGS);
}

bool Actions_Reroll(int client)
{
	g_Menu[client].waitSince = GetEngineTime();
	return Actions_Emit(client, TITAN_EV_ITEMS_LOADOUT_REROLL, new JSONObject(), TITAN_EV_ITEMS_LOADOUT_REROLL_FLAGS);
}

/* --------------------------------- results --------------------------------- */

static void Actions_ResultString(JSONObject result, const char[] key, char[] out, int maxlen)
{
	out[0] = '\0';
	if (result != null && result.HasKey(key))
	{
		result.GetString(key, out, maxlen);
	}
}

/** Player-facing text of a rejection code. */
static void Actions_FailureText(const char[] type, const char[] code, char[] out, int maxlen)
{
	if (StrEqual(code, "FAVOURITE"))
	{
		Format(out, maxlen, "You cannot %s favourited items.", StrEqual(type, TITAN_EV_ITEMS_SELL) ? "sell" : "delete");
	}
	else if (StrEqual(code, "ITEM_NOT_FOUND") || StrEqual(code, "ITEM_GONE"))
	{
		strcopy(out, maxlen, "The item does not exist or is no longer in your inventory.");
	}
	else if (StrEqual(code, "NOT_SELLABLE"))
	{
		strcopy(out, maxlen, "The shop does not buy back this item.");
	}
	else if (StrEqual(code, "PRICE_CHANGED"))
	{
		strcopy(out, maxlen, "The sell price has changed. Please try again.");
	}
	else if (StrEqual(code, "WRONG_SLOT") || StrEqual(code, "NOT_EQUIPPABLE") || StrEqual(code, "INVALID_SLOT"))
	{
		strcopy(out, maxlen, "This item cannot be equipped in that slot.");
	}
	else if (StrEqual(code, "RATE_LIMITED"))
	{
		strcopy(out, maxlen, "You are doing that too fast.");
	}
	else if (StrEqual(code, "FORBIDDEN_TYPE"))
	{
		strcopy(out, maxlen, "This server cannot do that.");
	}
	else
	{
		Format(out, maxlen, "That did not work (%s).", code);
	}
}

static void Actions_OnSuccess(int client, const char[] type, JSONObject result)
{
	char text[256];
	if (StrEqual(type, TITAN_EV_ITEMS_DELETE))
	{
		Items_Hud(client, false, "Item Deleted.");
		PrintToChat(client, "%s Item deleted.", CHAT_TAG);
		InvCache_Edit(client, Edit_Consume, g_Selected[client].inventoryId); // the list below is drawn from memory
		Backpack_ProcessPrevious(client);
	}
	else if (StrEqual(type, TITAN_EV_ITEMS_SELL))
	{
		int payout = result != null && result.HasKey("payoutCents") ? result.GetInt("payoutCents") : 0;
		char money[32];
		Titan_FormatCredits(payout, money, sizeof(money));
		Format(text, sizeof(text), "Item Sold (+%s).", money);
		Actions_Flash(client, text, 2);
		InvCache_Edit(client, Edit_Consume, g_Selected[client].inventoryId);
		Backpack_ProcessPrevious(client);
	}
	else if (StrEqual(type, TITAN_EV_ITEMS_PRESET_SET))
	{
		g_Menu[client].announceRefresh = true;
	}
	else if (StrEqual(type, TITAN_EV_ITEMS_LOADOUT_REROLL) && g_Menu[client].announceRefresh)
	{
		// Read the loadout after the roll (a read at the press could predate it).
		TitanAPI_RefreshPlayer(client, "loadout");
	}
}

/** The server applied an equip: write the slot it chose and the item as it shows it (text items). */
static void Actions_AdoptEquip(int client, PendingAction act, JSONObject result)
{
	char slot[SLOT_KEY_LEN];
	Actions_ResultString(result, "slot", slot, sizeof(slot));
	if (slot[0] == '\0' || Slots_IndexOf(slot) < 0)
	{
		return;
	}
	if (act.slot[0] != '\0' && !StrEqual(act.slot, slot))
	{
		// Shown in another slot than the server chose: that slot gets its item back.
		Slots_Patch(client, act.slot, act.prevRandom, act.prevName, act.prevQuality, act.prevRef, act.prevFn, act.prevType, false);
	}
	char name[ITEM_NAME_LEN];
	char quality[32];
	char itemRef[ITEM_ID_LEN];
	char itemFn[ITEM_FN_LEN];
	char itemType[ITEM_TYPE_LEN];
	Actions_ResultString(result, "name", name, sizeof(name));
	Actions_ResultString(result, "quality", quality, sizeof(quality));
	Actions_ResultString(result, "itemRef", itemRef, sizeof(itemRef));
	Actions_ResultString(result, "function", itemFn, sizeof(itemFn));
	Actions_ResultString(result, "type", itemType, sizeof(itemType));
	bool random = result.HasKey("random") && result.GetBool("random");
	SlotContent before;
	Slots_Read(client, slot, before);
	Slots_Patch(client, slot, random, name, quality, itemRef, itemFn, itemType);
	if (!random && !StrEqual(act.slot, slot))
	{
		if (!StrEqual(before.itemRef, itemRef))
		{
			Actions_Unmark(client, before.itemRef); // the item the server put aside
		}
		if (StrEqual(g_Selected[client].inventoryId, act.inventoryId))
		{
			strcopy(g_Selected[client].equippedSlot, sizeof(g_Selected[].equippedSlot), slot);
		}
		InvCache_Edit(client, Edit_Equipped, act.itemRef, true, slot);
	}
}

/** Undo what a refused action showed at the press. */
static void Actions_Rollback(int client, PendingAction act)
{
	bool selected = act.inventoryId[0] != '\0' && StrEqual(g_Selected[client].inventoryId, act.inventoryId);
	if (StrEqual(act.type, TITAN_EV_ITEMS_FAVOURITE))
	{
		if (selected)
		{
			g_Selected[client].favourite = act.favourite;
		}
		InvCache_Edit(client, Edit_Favourite, act.inventoryId, act.favourite);
	}
	else if (StrEqual(act.type, TITAN_EV_ITEMS_UNEQUIP_ALL))
	{
		TitanAPI_RefreshPlayer(client, "loadout"); // 76 slots: read them back instead
	}
	else
	{
		if (act.slot[0] != '\0')
		{
			Slots_Patch(client, act.slot, act.prevRandom, act.prevName, act.prevQuality, act.prevRef, act.prevFn, act.prevType);
		}
		if (StrEqual(act.type, TITAN_EV_ITEMS_EQUIP))
		{
			Actions_Unmark(client, act.itemRef);
		}
		if (act.prevRef[0] != '\0')
		{
			InvCache_Edit(client, Edit_Equipped, act.prevRef, true, act.slot);
		}
		if (selected)
		{
			strcopy(g_Selected[client].equippedSlot, sizeof(g_Selected[].equippedSlot), act.selectedSlot);
		}
		// Several presses on one slot may have overlapped: the server's loadout settles it.
		TitanAPI_RefreshPlayer(client, "loadout");
	}
	InvCache_Invalidate(client);
}

/** Legacy failure line (HUD and chat) of a refused or lost event. */
static void Actions_ShowFailure(int client, const char[] type, TitanEventStatus status, const char[] code)
{
	char text[192];
	if (status == TitanEvent_Expired)
	{
		strcopy(text, sizeof(text), "The request timed out. Nothing was changed or charged.");
	}
	else if (status == TitanEvent_Offline || status == TitanEvent_Dropped)
	{
		strcopy(text, sizeof(text), "Service temporarily unavailable. Please try again later.");
	}
	else
	{
		Actions_FailureText(type, code, text, sizeof(text));
	}
	Items_Hud(client, true, text);
	PrintToChat(client, "%s %s", CHAT_TAG, text);
}

/** The result of an action shown at the press: applied = done; else roll back and say so. */
static void Actions_OnPendingResult(int client, PendingAction act, bool applied, TitanEventStatus status,
	const char[] code, JSONObject result)
{
	bool loadout = StrEqual(act.type, TITAN_EV_ITEMS_UNEQUIP_ALL);
	if (applied)
	{
		if (StrEqual(act.type, TITAN_EV_ITEMS_EQUIP) && result != null)
		{
			Actions_AdoptEquip(client, act, result);
		}
		if (!StrEqual(act.type, TITAN_EV_ITEMS_FAVOURITE))
		{
			TitanPerf_Log(loadout ? "loadout" : "equip", "bg", act.pressedAt);
		}
		return;
	}
	Actions_Rollback(client, act);
	Actions_ShowFailure(client, act.type, status, code);
	if (g_Menu[client].inspectOpen && act.inventoryId[0] != '\0' && StrEqual(g_Selected[client].inventoryId, act.inventoryId))
	{
		Inspect_Panel(client);
	}
	else if (loadout)
	{
		Loadout_Menu(client);
	}
}

/** store.use (titan-store) of an item used from the inspect panel: one copy less; a chest's roll timed. */
static void Actions_OnUseResult(int client, bool applied)
{
	float since = g_Menu[client].useSince;
	if (since == 0.0)
	{
		return;
	}
	g_Menu[client].useSince = 0.0;
	if (GetEngineTime() - since > USE_RESULT_SECONDS)
	{
		return; // not the result of that press
	}
	if (g_Menu[client].useChest)
	{
		TitanPerf_Log("chest", "api", since);
	}
	if (applied && g_Menu[client].usedId[0] != '\0')
	{
		InvCache_Edit(client, Edit_Consume, g_Menu[client].usedId);
	}
	g_Menu[client].usedId[0] = '\0';
}

/** Legacy one-line confirmation panel (Handler_DoNothing). */
void Actions_Flash(int client, const char[] text, int seconds)
{
	Panel panel = new Panel();
	panel.DrawText(text);
	panel.Send(client, Items_PanelNothing, seconds);
	delete panel;
}

public int Items_PanelNothing(Menu menu, MenuAction action, int param1, int param2)
{
	return 0;
}

/** Legacy Timer_Loadout / Timer_Inventory: back to where the player came from. */
static void Actions_ReopenLater(int client, float delay)
{
	CreateTimer(delay, Timer_ActionsReopen, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_ActionsReopen(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0)
	{
		return Plugin_Stop;
	}
	if (g_Menu[client].fromLoadout)
	{
		g_Menu[client].fromLoadout = false;
		g_Menu[client].region[0] = '\0';
		Loadout_Menu(client);
	}
	else
	{
		Backpack_Open(client, View_All, "");
	}
	return Plugin_Stop;
}

public void TitanAPI_OnEventResult(const char[] eventId, const char[] type, const char[] steamId64,
	TitanEventStatus status, const char[] code, JSONObject result)
{
	InvCache_OnEventResult(type, steamId64, status);
	if (status == TitanEvent_Retry || !g_bApi)
	{
		return;
	}
	bool use = StrEqual(type, TITAN_EV_STORE_USE);
	if (!use && (StrContains(type, "items.") != 0 || StrEqual(type, TITAN_EV_ITEMS_TRADE_LINK)))
	{
		return;
	}
	// Taken before the player check: an entry never outlives its result.
	PendingAction act;
	bool pending = Actions_TakePending(eventId, act);
	int client = TitanAPI_FindClientBySteamId64(steamId64);
	if (!Items_IsHuman(client))
	{
		return;
	}
	bool applied = status == TitanEvent_Applied || status == TitanEvent_Duplicate;
	if (use)
	{
		Actions_OnUseResult(client, applied);
		return;
	}
	if (pending)
	{
		if (act.userId == GetClientUserId(client))
		{
			Actions_OnPendingResult(client, act, applied, status, code, result);
		}
		return;
	}
	if (StrEqual(type, TITAN_EV_ITEMS_EQUIP) || StrEqual(type, TITAN_EV_ITEMS_UNEQUIP)
		|| StrEqual(type, TITAN_EV_ITEMS_UNEQUIP_ALL) || StrEqual(type, TITAN_EV_ITEMS_FAVOURITE))
	{
		return; // shown at its press, which this plugin no longer knows (reload): the section settles it
	}
	// A new preset waits on for the loadout section; a reroll shows no panel.
	if (!StrEqual(type, TITAN_EV_ITEMS_LOADOUT_REROLL) && !(applied && StrEqual(type, TITAN_EV_ITEMS_PRESET_SET)))
	{
		Titan_HideLoading(client);
		g_Menu[client].awaitLoadout = false; // refused: no loadout menu follows
	}
	if (applied)
	{
		Actions_OnSuccess(client, type, result);
		return;
	}
	if (StrEqual(type, TITAN_EV_ITEMS_LOADOUT_REROLL))
	{
		// Not applied: the next load of this session rolls again.
		g_Menu[client].rolledSession[0] = '\0';
		if (!g_Menu[client].announceRefresh)
		{
			return;
		}
		g_Menu[client].announceRefresh = false;
	}
	Actions_ShowFailure(client, type, status, code);
	if (g_Selected[client].inventoryId[0] != '\0'
		&& (StrEqual(type, TITAN_EV_ITEMS_DELETE) || StrEqual(type, TITAN_EV_ITEMS_SELL)))
	{
		Inspect_Open(client, g_Selected[client].inventoryId);
	}
}
