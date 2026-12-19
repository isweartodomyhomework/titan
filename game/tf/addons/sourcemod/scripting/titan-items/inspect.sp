// titan-items: the item inspect panel (legacy titan/item/inventory/inspect.sp).
// One inventory row comes from GET /players/:id/inventory/:inventoryId. The
// panel keys are mapped to actions while it is drawn, so the buttons always do
// what they say (the legacy panel and its callback disagreed for some types).

static const char g_EquippableTypes[][] =
{
	"Badge", "Name Tag", "Name Dye", "Chat Dye", "Battle Call", "Medic Cry", "Taunt Reaction",
	"Trail", "REM", "Dispenser Theme", "Charge Reaction", "Ubercharge Reaction", "Death Cry"
};

static bool Inspect_TypeContains(int client, const char[] needle)
{
	return StrContains(g_Selected[client].type, needle) != -1;
}

static bool Inspect_IsEquippableType(int client)
{
	for (int i = 0; i < sizeof(g_EquippableTypes); i++)
	{
		if (Inspect_TypeContains(client, g_EquippableTypes[i]))
		{
			return true;
		}
	}
	return false;
}

/** Inspect_Fetch modes. */
#define INSPECT_WAIT 0         // a player waits: then the panel
#define INSPECT_BEHIND 1       // the panel shows cached data: refresh it behind
#define INSPECT_BEHIND_LAST 2  // the same, after an item moved during the first read (no third read)
#define INSPECT_SELL 3         // a player waits: then the sell panel

/**
 * Open the inspect panel of an owned inventory row. From memory at once when
 * the row or its detail is cached (titan-items/invcache.sp); the detail
 * (description, level, sell price) is then read behind and the panel redrawn
 * only if it is still open and changed.
 */
void Inspect_Open(int client, const char[] inventoryId)
{
	float startedAt = GetEngineTime();
	char path[128];
	if (!Inspect_Path(client, inventoryId, path, sizeof(path)))
	{
		Items_Unavailable(client);
		return;
	}
	SelectedItem item;
	bool fresh;
	if (!Inspect_FromCache(client, inventoryId, item, fresh))
	{
		Items_Loading(client);
		Inspect_Fetch(client, inventoryId, INSPECT_WAIT, Items_RequestData(client), startedAt);
		return;
	}
	Items_RequestData(client); // a panel still awaited from the API no longer opens
	Titan_ResetLoading(client);
	g_Selected[client] = item;
	Preview_Show(client);
	Inspect_Panel(client);
	TitanPerf_Log("inspect", "cache", startedAt);
	if (!fresh)
	{
		Inspect_Fetch(client, inventoryId, INSPECT_BEHIND, GetClientUserId(client), startedAt);
	}
}

static bool Inspect_Path(int client, const char[] inventoryId, char[] path, int maxlen)
{
	char suffix[64];
	Format(suffix, sizeof(suffix), "/inventory/%s", inventoryId);
	return Items_PlayerPath(client, suffix, path, maxlen);
}

/** GET one inventory row; `token`: Items_RequestData for a waiting player, else the userid. */
static void Inspect_Fetch(int client, const char[] inventoryId, int mode, int token, float startedAt)
{
	char path[128];
	if (!Inspect_Path(client, inventoryId, path, sizeof(path)))
	{
		return;
	}
	DataPack pack = new DataPack();
	pack.WriteCell(mode);
	pack.WriteCell(token);
	pack.WriteCell(InvCache_Epoch(client));
	pack.WriteFloat(startedAt);
	pack.WriteString(inventoryId);
	TitanAPI_Get(path, null, Inspect_OnDetail, pack);
}

/** The cached detail of the row, else its backpack row (no description yet); false when neither. */
static bool Inspect_FromCache(int client, const char[] inventoryId, SelectedItem item, bool &fresh)
{
	JSON detail = InvCache_GetDetail(client, inventoryId, fresh);
	if (detail != null)
	{
		Inspect_Fill(view_as<JSONObject>(detail), item);
		delete detail;
		return true;
	}
	fresh = false;
	JSONObject row = InvCache_FindRow(client, "inventoryId", inventoryId);
	if (row == null)
	{
		return false;
	}
	row.GetString("inventoryId", item.inventoryId, sizeof(item.inventoryId));
	row.GetString("itemRef", item.itemRef, sizeof(item.itemRef));
	row.GetString("name", item.name, sizeof(item.name));
	row.GetString("quality", item.quality, sizeof(item.quality));
	row.GetString("type", item.type, sizeof(item.type));
	row.GetString("function", item.itemFn, sizeof(item.itemFn));
	item.favourite = row.GetBool("favourite");
	item.count = row.GetInt("count");
	delete row;
	// The detail's equippedSlots/equipSlots, from the local loadout and slot table.
	Slots_FindByRef(client, item.itemRef, item.equippedSlot, sizeof(item.equippedSlot));
	item.equippable = Slots_TypeFits(item.type);
	item.detailed = false;
	return true;
}

/** SelectedItem of a GET .../inventory/:id answer. */
static void Inspect_Fill(JSONObject obj, SelectedItem item)
{
	obj.GetString("inventoryId", item.inventoryId, sizeof(item.inventoryId));
	obj.GetString("itemRef", item.itemRef, sizeof(item.itemRef));
	obj.GetString("name", item.name, sizeof(item.name));
	obj.GetString("quality", item.quality, sizeof(item.quality));
	obj.GetString("type", item.type, sizeof(item.type));
	obj.GetString("function", item.itemFn, sizeof(item.itemFn));
	obj.GetString("description", item.description, sizeof(item.description));
	item.favourite = obj.GetBool("favourite");
	item.sellable = obj.GetBool("sellable");
	item.sellPriceCents = obj.GetInt("sellPriceCents");
	item.priceCents = obj.GetInt("priceCents");
	item.count = obj.GetInt("count");
	// Optional keys: the copy's server-rolled level and the shared type text.
	item.level = obj.HasKey("level") ? obj.GetInt("level") : 0;
	item.explanation[0] = '\0';
	if (obj.HasKey("typeExplanation"))
	{
		obj.GetString("typeExplanation", item.explanation, sizeof(item.explanation));
	}
	item.equippedSlot[0] = '\0';
	JSONArray equipped = view_as<JSONArray>(obj.Get("equippedSlots"));
	if (equipped != null && equipped.Length > 0)
	{
		equipped.GetString(0, item.equippedSlot, sizeof(item.equippedSlot));
	}
	delete equipped;
	JSONArray fits = view_as<JSONArray>(obj.Get("equipSlots"));
	item.equippable = fits != null && fits.Length > 0;
	delete fits;
	item.detailed = true;
}

/** What the panel shows of an item (a redraw only when it changed). */
static int Inspect_Sig(SelectedItem item)
{
	int sig = 17 + item.level * 31 + item.count * 7 + (item.favourite ? 1 : 0) + (item.equippable ? 2 : 0);
	sig = Items_Hash(sig, item.name);
	sig = Items_Hash(sig, item.quality);
	sig = Items_Hash(sig, item.type);
	sig = Items_Hash(sig, item.description);
	sig = Items_Hash(sig, item.explanation);
	return Items_Hash(sig, item.equippedSlot);
}

/** Legacy Inv_CreateItem(..., bSearchItemId = true): inspect the first owned copy of an item. */
void Inspect_OpenByRef(int client, const char[] itemRef)
{
	// A cached backpack row of the item: no read to find its copy.
	JSONObject row = InvCache_FindRow(client, "itemRef", itemRef);
	if (row != null)
	{
		char id[ITEM_ID_LEN];
		row.GetString("inventoryId", id, sizeof(id));
		delete row;
		Inspect_Open(client, id);
		return;
	}
	char path[96];
	if (!Items_PlayerPath(client, "/inventory", path, sizeof(path)))
	{
		Items_Unavailable(client);
		return;
	}
	Items_Loading(client);
	StringMap query = new StringMap();
	query.SetString("itemId", itemRef);
	query.SetString("limit", "1");
	TitanAPI_Get(path, query, Inspect_OnFirstCopy, Items_RequestData(client));
	delete query;
}

public void Inspect_OnFirstCopy(int status, JSON body, const char[] error, any data)
{
	int client = Items_RequestClient(data);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	if (status != 200 || body == null)
	{
		Items_Unavailable(client);
		return;
	}
	JSONArray rows = view_as<JSONArray>(view_as<JSONObject>(body).Get("items"));
	if (rows == null || rows.Length == 0)
	{
		delete rows;
		// The equipped item is no longer owned: offer the slot's item list instead.
		Backpack_Open(client, View_Type, g_Menu[client].filter);
		return;
	}
	JSONObject row = view_as<JSONObject>(rows.Get(0));
	char id[ITEM_ID_LEN];
	row.GetString("inventoryId", id, sizeof(id));
	delete row;
	delete rows;
	Inspect_Open(client, id);
}

public void Inspect_OnDetail(int status, JSON body, const char[] error, any data)
{
	DataPack pack = view_as<DataPack>(data);
	pack.Reset();
	int mode = pack.ReadCell();
	int token = pack.ReadCell();
	int epoch = pack.ReadCell();
	float startedAt = pack.ReadFloat();
	char inventoryId[ITEM_ID_LEN];
	pack.ReadString(inventoryId, sizeof(inventoryId));
	delete pack;
	if (mode == INSPECT_BEHIND || mode == INSPECT_BEHIND_LAST)
	{
		Inspect_OnBehind(GetClientOfUserId(token), mode, status, body, epoch, startedAt, inventoryId);
		return;
	}

	int client = Items_RequestClient(token);
	if (client == 0 || !Titan_HideLoading(client))
	{
		return;
	}
	TitanPerf_Log("inspect", "api", startedAt);
	if (status == 404)
	{
		InvCache_ForgetDetail(client, inventoryId);
		PrintToChat(client, "%s The item does not exist or is no longer in your inventory.", CHAT_TAG);
		Backpack_ProcessPrevious(client);
		return;
	}
	if (status != 200 || body == null)
	{
		Items_Unavailable(client);
		return;
	}
	InvCache_PutDetail(client, inventoryId, epoch, body);
	SelectedItem item;
	Inspect_Fill(view_as<JSONObject>(body), item);
	g_Selected[client] = item;
	if (mode == INSPECT_SELL)
	{
		Sell_Panel(client);
		return;
	}
	Preview_Show(client);
	Inspect_Panel(client);
}

/** The detail read behind a cached panel arrived. */
static void Inspect_OnBehind(int client, int mode, int status, JSON body, int epoch, float startedAt, const char[] inventoryId)
{
	if (client == 0)
	{
		return;
	}
	TitanPerf_Log("inspect", "bg", startedAt);
	bool selected = StrEqual(g_Selected[client].inventoryId, inventoryId);
	bool shown = selected && g_Menu[client].inspectOpen;
	if (status == 404)
	{
		InvCache_ForgetDetail(client, inventoryId);
		if (shown)
		{
			g_Menu[client].inspectOpen = false;
			PrintToChat(client, "%s The item does not exist or is no longer in your inventory.", CHAT_TAG);
			Backpack_ProcessPrevious(client);
		}
		return;
	}
	if (status != 200 || body == null)
	{
		return; // the cached panel stays
	}
	InvCache_PutDetail(client, inventoryId, epoch, body); // an outdated read only fills a gap
	if (epoch != InvCache_Epoch(client))
	{
		// An item moved (or was changed here) during the read: it may be older than the panel.
		if (mode == INSPECT_BEHIND && shown)
		{
			Inspect_Fetch(client, inventoryId, INSPECT_BEHIND_LAST, GetClientUserId(client), GetEngineTime());
		}
		return;
	}
	if (!selected)
	{
		return;
	}
	SelectedItem item;
	Inspect_Fill(view_as<JSONObject>(body), item);
	bool changed = Inspect_Sig(item) != Inspect_Sig(g_Selected[client]);
	g_Selected[client] = item; // sell price, level, description
	if (shown && changed)
	{
		Inspect_Panel(client);
	}
}

static void Inspect_Key(Panel panel, int client, int &key, const char[] label, InspectAction action, int style = ITEMDRAW_DEFAULT)
{
	panel.DrawItem(label, style);
	key++;
	if (key < sizeof(g_InspectKeys[]))
	{
		g_InspectKeys[client][key] = action;
	}
}

void Inspect_Panel(int client)
{
	for (int i = 0; i < sizeof(g_InspectKeys[]); i++)
	{
		g_InspectKeys[client][i] = Action_None;
	}
	char title[512], kind[96], typeName[64];
	TitanItems_TypeName(g_Selected[client].type, typeName, sizeof(typeName));
	// TF2 style "Level 42 Trail" when the copy has a level.
	if (g_Selected[client].level > 0)
	{
		Format(kind, sizeof(kind), "Level %d %s", g_Selected[client].level, typeName);
	}
	else
	{
		strcopy(kind, sizeof(kind), typeName);
	}
	Format(title, sizeof(title), "%s%s %s\n%s", g_Selected[client].favourite ? "★" : "", g_Selected[client].quality, g_Selected[client].name, kind);
	Titan_RemoveHexColors(title, sizeof(title));

	Panel panel = new Panel();
	panel.SetTitle(title);
	int key = 0;
	Inspect_Key(panel, client, key, " ", Action_None, ITEMDRAW_SPACER);
	panel.DrawText(g_Selected[client].description);
	if (g_Selected[client].explanation[0] != '\0')
	{
		panel.DrawText(" ");
		panel.DrawText(g_Selected[client].explanation);
	}
	Inspect_Key(panel, client, key, " ", Action_None, ITEMDRAW_SPACER);

	char favourite[16];
	strcopy(favourite, sizeof(favourite), g_Selected[client].favourite ? "Unfavourite" : "Favourite");
	bool equipped = g_Selected[client].equippedSlot[0] != '\0';
	bool usable = Inspect_TypeContains(client, "Emote") || Inspect_TypeContains(client, "Consumable");
	InspectAction use = Inspect_TypeContains(client, "Emote") ? Action_Emote : Action_Use;
	InspectAction toggle = equipped ? Action_Unequip : Action_Equip;
	char toggleLabel[16];
	strcopy(toggleLabel, sizeof(toggleLabel), equipped ? "Unequip" : "Equip");

	if (usable)
	{
		Inspect_Key(panel, client, key, "Use", use);
		Inspect_Key(panel, client, key, favourite, Action_Favourite);
		Inspect_Key(panel, client, key, toggleLabel, toggle);
		Inspect_Key(panel, client, key, "Delete", Action_Delete);
	}
	else if (equipped || Inspect_IsEquippableType(client) || g_Selected[client].equippable)
	{
		Inspect_Key(panel, client, key, toggleLabel, toggle);
		Inspect_Key(panel, client, key, favourite, Action_Favourite);
		Inspect_Key(panel, client, key, "Delete", Action_Delete);
	}
	else if (StrEqual(g_Selected[client].type, "Miscellaneous"))
	{
		Inspect_Key(panel, client, key, "Use", Action_Use);
		Inspect_Key(panel, client, key, favourite, Action_Favourite);
		Inspect_Key(panel, client, key, "Delete", Action_Delete);
	}
	else if (StrEqual(g_Selected[client].type, "Weapon"))
	{
		Inspect_Key(panel, client, key, "Draw", Action_Draw);
		Inspect_Key(panel, client, key, favourite, Action_Favourite);
		Inspect_Key(panel, client, key, "Delete", Action_Delete);
	}
	else
	{
		Inspect_Key(panel, client, key, favourite, Action_Favourite);
		Inspect_Key(panel, client, key, "Delete", Action_Delete);
	}
	panel.DrawText(" ");
	while (key < 7)
	{
		Inspect_Key(panel, client, key, " ", Action_None, ITEMDRAW_NOTEXT);
	}
	if (g_Menu[client].fromLoadout)
	{
		Inspect_Key(panel, client, key, "[< Loadout]", Action_Back, ITEMDRAW_CONTROL);
		Inspect_Key(panel, client, key, " ", Action_None, ITEMDRAW_NOTEXT);
	}
	else
	{
		Inspect_Key(panel, client, key, "[< Inventory]", Action_Back, ITEMDRAW_CONTROL);
		Inspect_Key(panel, client, key, "[> Sell]", Action_Sell, ITEMDRAW_CONTROL);
	}
	Inspect_Key(panel, client, key, "[Close]", Action_Close, ITEMDRAW_CONTROL);
	panel.Send(client, Inspect_PanelHandler, MENU_TIME_FOREVER);
	delete panel;
	// After Send: the panel it replaces is cancelled inside the call.
	g_Menu[client].inspectOpen = true;
}

public int Inspect_PanelHandler(Menu menu, MenuAction action, int client, int key)
{
	if ((action == MenuAction_Select || action == MenuAction_Cancel) && client > 0 && client <= MaxClients)
	{
		g_Menu[client].inspectOpen = false; // replaced, closed or answered: no redraw behind
	}
	if (action != MenuAction_Select || !Items_IsHuman(client) || key < 1 || key >= sizeof(g_InspectKeys[]))
	{
		return 0;
	}
	switch (g_InspectKeys[client][key])
	{
		case Action_Use:
		{
			Inspect_Use(client);
		}
		case Action_Emote:
		{
			if (g_bEffects)
			{
				TitanEffects_Emote(client, g_Selected[client].itemFn);
			}
			Backpack_ProcessPrevious(client);
		}
		case Action_Draw:
		{
			if (g_bEffects)
			{
				TitanEffects_DrawWeapon(client, g_Selected[client].itemFn);
			}
			Backpack_ProcessPrevious(client);
		}
		// Equip, unequip and favourite answer at once (titan-items/actions.sp).
		case Action_Equip:
		{
			Actions_Equip(client);
		}
		case Action_Unequip:
		{
			Actions_Unequip(client, g_Menu[client].fromLoadout && g_Menu[client].region[0] != '\0'
				? g_Menu[client].region : g_Selected[client].equippedSlot);
		}
		case Action_Favourite:
		{
			Actions_Favourite(client);
		}
		case Action_Delete:
		{
			if (g_Selected[client].favourite)
			{
				Items_Hud(client, true, "You cannot delete favourited items.");
				PrintToChat(client, "%s You cannot delete favourited items.", CHAT_TAG);
				Inspect_Panel(client);
			}
			else
			{
				Items_Loading(client);
				Actions_Delete(client);
			}
		}
		case Action_Back:
		{
			Backpack_ProcessPrevious(client);
		}
		case Action_Sell:
		{
			if (g_Selected[client].detailed)
			{
				Sell_Panel(client);
			}
			else
			{
				// The panel came from the cached row: the sell price is not known yet.
				Items_Loading(client);
				Inspect_Fetch(client, g_Selected[client].inventoryId, INSPECT_SELL, Items_RequestData(client), GetEngineTime());
			}
		}
	}
	return 0;
}

/** "Use" of consumables and miscellaneous items belongs to the store plugins. */
static void Inspect_Use(int client)
{
	float startedAt = GetEngineTime();
	bool chest = StrContains(g_Selected[client].itemFn, "chest", false) != -1
		&& StrContains(g_Selected[client].itemFn, "fragment", false) == -1;
	Action result = Plugin_Continue;
	Call_StartForward(g_fwdItemUse);
	Call_PushCell(client);
	Call_PushString(g_Selected[client].inventoryId);
	Call_PushString(g_Selected[client].itemRef);
	Call_PushString(g_Selected[client].type);
	Call_PushString(g_Selected[client].itemFn);
	Call_Finish(result);
	if (result < Plugin_Handled)
	{
		PrintToChat(client, "%s This item cannot be used right now.", CHAT_TAG);
		Inspect_Panel(client);
		return;
	}
	// titan-store answered at once ("Opening Chest..", its own double-press guard)
	// and sends store.use: its result consumes the copy here and ends the roll timing.
	if (g_Menu[client].useSince == 0.0 || startedAt - g_Menu[client].useSince > USE_RESULT_SECONDS)
	{
		g_Menu[client].useSince = startedAt;
		g_Menu[client].useChest = chest;
		strcopy(g_Menu[client].usedId, sizeof(g_Menu[].usedId), g_Selected[client].inventoryId);
	}
	if (chest)
	{
		TitanPerf_Log("chest", "cache", startedAt);
	}
}
