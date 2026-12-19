// titan-consumables: applying consumes from TitanAPI_OnEventResult. The
// effect runs only for an `applied` consume (or a `duplicate` this plugin was
// still waiting for); when it cannot be delivered any more the plugin emits
// `store.consume.undelivered` (refunded once by the server, within 120 s).

/** Every consumable function this plugin can deliver (contract CONSUMABLE_FUNCTIONS). */
bool Results_IsKnownFunction(const char[] fn)
{
	static const char known[][] = {
		"Item_AbyssBreak", "Item_Anomaly", "Item_BasketOfEggs", "Item_BeastSoul", "Item_ChatMegaphone",
		"Item_ContractBooster", "Item_Deflator", "Item_DrTrager", "Item_DudNuke",
		"Item_EncoreTicket", "Item_EntryTicket", "Item_EscapeTicket", "Item_EternalMidnight", "Item_GlowingDust",
		"Item_GoldenKey", "Item_HorsemannEgg", "Item_HotPotato", "Item_InflatableHands", "Item_InflatableHead",
		"Item_InflatableTorso", "Item_JuggernautDisc", "Item_KickYourself", "Item_MagicCircle", "Item_MapBallot",
		"Item_MedalShower", "Item_MerasmusEgg", "Item_MonoculusEgg", "Item_Nuke", "Item_PandorasCamp", "Item_PartyPack",
		"Item_PartyPopper", "Item_Pinata", "Item_PocketRTD", "Item_QuestAlter", "Item_QueueCutter", "Item_Reanimate",
		"Item_Saxxy", "Item_SkeletonHordeEgg", "Item_Slender_SpecialRound", "Item_SpaceWarp", "Item_SSfSS",
		"Item_StackOfChests", "Item_TheDesigner", "Item_ThanosSnap", "Item_WeatherMachine"
	};
	for (int i = 0; i < sizeof(known); i++)
	{
		if (StrEqual(fn, known[i]))
		{
			return true;
		}
	}
	return false;
}

/** Run the in-game effect of consume `eventId`. False = not delivered (refund). */
static bool Results_ApplyEffect(int client, const ConsumePending pending, const char[] eventId)
{
	char fn[48];
	strcopy(fn, sizeof(fn), pending.func);
	if (StrEqual(fn, "Item_StackOfChests") || StrEqual(fn, "Item_BasketOfEggs") || StrEqual(fn, "Item_QuestAlter")
		|| StrEqual(fn, "Item_GoldenKey") || Results_IsApiOnly(fn))
	{
		return true; // server-side: the grants are in the result (never refunded)
	}
	if (!Gamemode_IsDodgeball() && !Gamemode_IsRoundActive())
	{
		return false; // the round ended while the consume was in flight
	}
	if (StrEqual(fn, "Item_Reanimate"))
	{
		return Reanimate_Apply(client, pending.target, pending.quality);
	}
	if (Aoe_IndexOf(fn) != -1)
	{
		return Aoe_Apply(client, fn);
	}
	if (StrEqual(fn, "Item_Saxxy"))
	{
		return Player_Saxxy(client);
	}
	if (StrEqual(fn, "Item_GlowingDust"))
	{
		return Player_GlowingDust(client);
	}
	if (StrEqual(fn, "Item_InflatableHead") || StrEqual(fn, "Item_InflatableHands") || StrEqual(fn, "Item_InflatableTorso"))
	{
		return Player_Inflatable(client, fn);
	}
	if (StrEqual(fn, "Item_TheDesigner"))
	{
		return Player_Designer(client);
	}
	if (StrEqual(fn, "Item_SpaceWarp"))
	{
		return Player_SpaceWarp(client);
	}
	if (StrEqual(fn, "Item_Nuke"))
	{
		return World_Nuke(client);
	}
	if (StrEqual(fn, "Item_ThanosSnap"))
	{
		return World_ThanosSnap(client);
	}
	if (StrEqual(fn, "Item_MerasmusEgg"))
	{
		return World_MerasmusEgg(client);
	}
	if (StrEqual(fn, "Item_MonoculusEgg"))
	{
		return World_MonoculusEgg(client);
	}
	if (StrEqual(fn, "Item_SkeletonHordeEgg"))
	{
		return World_SkeletonHordeEgg(client);
	}
	if (StrEqual(fn, "Item_EncoreTicket"))
	{
		return Encore_Apply(client);
	}
	if (StrEqual(fn, "Item_MapBallot"))
	{
		return Ballot_Apply(client, pending.choice);
	}
	if (StrEqual(fn, "Item_HorsemannEgg"))
	{
		return Horsemann_Apply(client);
	}
	if (StrEqual(fn, "Item_PartyPopper"))
	{
		return Party_Apply(client);
	}
	if (StrEqual(fn, "Item_Deflator"))
	{
		return Deflator_Apply(client);
	}
	if (StrEqual(fn, "Item_DudNuke"))
	{
		return World_DudNuke(client);
	}
	if (StrEqual(fn, "Item_WeatherMachine"))
	{
		return Weather_Apply(client);
	}
	if (StrEqual(fn, "Item_MedalShower"))
	{
		return Medal_Apply(client);
	}
	if (StrEqual(fn, "Item_Pinata"))
	{
		return Pinata_Apply(client);
	}
	if (StrEqual(fn, "Item_ChatMegaphone"))
	{
		return Megaphone_Apply(client, eventId); // refunded later when no line comes
	}
	if (StrEqual(fn, "Item_HotPotato"))
	{
		return Potato_Apply(client);
	}
	return Bridge_Apply(client, fn);
}

/**
 * Consumables whose whole effect is on the server (#930 batch 2): the Party
 * Pack's server XP boost and the Contract Booster. The plugin only calls them
 * out; it never refunds them.
 */
static bool Results_IsApiOnly(const char[] fn)
{
	return StrEqual(fn, "Item_PartyPack") || StrEqual(fn, "Item_ContractBooster");
}

/** The chat call-out (and server log line) of an applied API-only consumable. */
static void Results_CallOutApiOnly(int client, const char[] fn)
{
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	if (StrEqual(fn, "Item_PartyPack"))
	{
		Titan_PrintPlainAll("%s opened a \x07AC00E6Party Pack\x01: +20%% XP for everyone on this server for 30 minutes!", name);
		LogMessage("Party Pack: %L started +20%% XP for everyone on this server for 30 minutes", client);
	}
	else if (StrEqual(fn, "Item_ContractBooster"))
	{
		Titan_PrintPlainAll("%s used a \x07008EC1Contract Booster\x01: double contract progress for 45 minutes!", name);
		LogMessage("Contract Booster: %L doubled their contract progress for 45 minutes", client);
	}
}

/** Fill a pending record from the result when this plugin lost it (reload). */
static void Results_FromResult(int client, JSONObject result, ConsumePending pending)
{
	pending.userid = GetClientUserId(client);
	pending.slot = result.GetInt("slot");
	pending.target = 0;
	pending.session[0] = '\0';
	pending.choice[0] = '\0'; // a Map Ballot lost its pick: refunded
	JSONObject item = view_as<JSONObject>(result.Get("item"));
	item.GetString("itemRef", pending.itemRef, sizeof(pending.itemRef));
	item.GetString("function", pending.func, sizeof(pending.func));
	item.GetString("name", pending.name, sizeof(pending.name));
	item.GetString("quality", pending.quality, sizeof(pending.quality));
	delete item;
}

void Results_OnConsume(const char[] eventId, const char[] steamId64, TitanEventStatus status,
                       const char[] code, JSONObject result)
{
	ConsumePending pending;
	bool known = g_Pending.GetArray(eventId, pending, sizeof(pending));
	g_Pending.Remove(eventId);
	int client = g_bApi ? TitanAPI_FindClientBySteamId64(steamId64) : 0;
	if (client == 0)
	{
		// Gone: no session to emit the refund from (the server never applies a late effect).
		return;
	}
	if (status == TitanEvent_Duplicate && !known)
	{
		return; // delivered before a reload
	}
	if (status != TitanEvent_Applied && status != TitanEvent_Duplicate)
	{
		Results_ShowFailure(client, status, code, pending.name);
		return;
	}
	if (result == null)
	{
		return;
	}
	if (!known)
	{
		Results_FromResult(client, result, pending);
	}
	bool serverSide = result.GetBool("serverSide");
	char session[80];
	TitanAPI_GetSessionId(client, session, sizeof(session));
	bool sameSession = pending.session[0] == '\0' || StrEqual(session, pending.session);
	bool delivered = sameSession && Results_ApplyEffect(client, pending, eventId);
	if (!delivered && !serverSide)
	{
		Results_Undelivered(client, eventId);
		return;
	}
	int team = StrEqual(pending.func, "Item_Reanimate") ? GetClientTeam(client) : 0;
	Cons_PrintItemMessage(client, "consumed", pending.quality, pending.name, team);
	if (StrEqual(pending.func, "Item_GoldenKey"))
	{
		Titan_PrintToChat(client, "Golden Key ready: your next chest rolls twice and you keep the better item.");
	}
	if (Results_IsApiOnly(pending.func))
	{
		Results_CallOutApiOnly(client, pending.func);
	}
	if (result.GetBool("questAltered"))
	{
		Titan_PrintToChat(client, "Your contract replace timer has been reset.");
		FakeClientCommandEx(client, "sm_quests");
	}
	JSONArray grants = view_as<JSONArray>(result.Get("grants"));
	Results_ShowGrants(client, pending.func, grants);
	delete grants;
	Slots_Load(client);
}

static void Results_ShowFailure(int client, TitanEventStatus status, const char[] code, const char[] name)
{
	if (status == TitanEvent_Expired)
	{
		Titan_PrintToChat(client, "Using the consumable timed out. The item was not consumed.");
	}
	else if (StrEqual(code, "NOT_OWNED"))
	{
		Titan_PrintPlain(client, "\x07FF4040You do not have any %ss.", name[0] != '\0' ? name : "item");
		TitanAPI_RefreshPlayer(client, "inventory,loadout");
	}
	else if (StrEqual(code, "GOLDEN_KEY_ARMED"))
	{
		Titan_PrintPlain(client, "\x07FF4040You already have a Golden Key waiting for your next chest. The item was not consumed.");
	}
	else if (StrEqual(code, "PARTY_PACK_ACTIVE"))
	{
		Titan_PrintPlain(client, "\x07FF4040A Party Pack is already running on this server. The item was not consumed.");
	}
	else if (StrEqual(code, "CONTRACT_NONE"))
	{
		Titan_PrintPlain(client, "\x07FF4040You have no active contract to boost. The item was not consumed.");
	}
	else if (StrEqual(code, "CONTRACT_PLAYER_JOB"))
	{
		Titan_PrintPlain(client, "\x07FF4040Player-made jobs cannot be boosted. The item was not consumed.");
	}
	else if (StrEqual(code, "CONTRACT_BOOST_ACTIVE"))
	{
		Titan_PrintPlain(client, "\x07FF4040A Contract Booster is already running on your contract. The item was not consumed.");
	}
	else if (status == TitanEvent_Rejected)
	{
		Titan_PrintPlain(client, "\x07FF4040This item is not meant to be used here. The item was not consumed. (%s)", code);
	}
}

/** The actor's view of server-side grants (one line per received item for the actor). */
static void Results_ShowGrants(int client, const char[] fn, JSONArray grants)
{
	char steamId[24], mine[24], name[96], quality[24];
	TitanAPI_GetSteamId64(client, mine, sizeof(mine));
	int others = 0;
	for (int i = 0; i < grants.Length; i++)
	{
		JSONObject granted = view_as<JSONObject>(grants.Get(i));
		granted.GetString("steamId", steamId, sizeof(steamId));
		granted.GetString("name", name, sizeof(name));
		granted.GetString("quality", quality, sizeof(quality));
		delete granted;
		if (StrEqual(steamId, mine))
		{
			Cons_PrintItemMessage(client, StrEqual(fn, "Item_StackOfChests") ? "received from a stack of chests" : "received from an egg basket", quality, name);
		}
		else
		{
			others++;
		}
	}
	if (others > 0)
	{
		char sharerName[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(client, sharerName, sizeof(sharerName));
		Titan_PrintPlainAll("%s shared a %s with %d other player%s!", sharerName,
			StrEqual(fn, "Item_StackOfChests") ? "Stack of Chests" : "Basket of Eggs", others, others == 1 ? "" : "s");
	}
}

/** `store.gift` notice: a stack of chests / basket of eggs of another player gave us an item. */
void Results_OnGift(int client, JSONObject data)
{
	if (data == null || !data.HasKey("item"))
	{
		return;
	}
	char source[32], name[96], quality[24];
	data.GetString("source", source, sizeof(source));
	JSONObject item = view_as<JSONObject>(data.Get("item"));
	item.GetString("name", name, sizeof(name));
	item.GetString("quality", quality, sizeof(quality));
	delete item;
	char color[8], display[128];
	Cons_RarityColor(quality, color, sizeof(color));
	strcopy(display, sizeof(display), name);
	Titan_RemoveHexColors(display, sizeof(display));
	PrintToChat(client, "\x01You have %s: \x07%s%s",
		StrEqual(source, "Item_StackOfChests") ? "received from a stack of chests" : "received from an egg basket", color, display);
}

/** Ask the server to refund a consume whose effect could not be delivered (also the Chat Megaphone's wait). */
void Results_Undelivered(int client, const char[] consumeEventId)
{
	JSONObject payload = new JSONObject();
	payload.SetString("consumeEventId", consumeEventId);
	payload.SetString("reason", IsPlayerAlive(client) ? "notDelivered" : "dead");
	bool queued = TitanAPI_Emit(client, TITAN_EV_STORE_CONSUME_UNDELIVERED, payload, TITAN_EV_STORE_CONSUME_UNDELIVERED_FLAGS);
	delete payload;
	Titan_PrintToChat(client, queued ? "The item could not be used right now. It will be returned to your inventory."
		: "The item could not be used right now.");
}

void Results_OnRefund(const char[] steamId64, TitanEventStatus status, const char[] code)
{
	int client = g_bApi ? TitanAPI_FindClientBySteamId64(steamId64) : 0;
	if (client == 0 || status == TitanEvent_Duplicate)
	{
		return;
	}
	if (status == TitanEvent_Applied)
	{
		Titan_PrintPlain(client, "Your unused consumable was returned to your inventory.");
		Slots_Load(client);
	}
	else if (status == TitanEvent_Rejected && !StrEqual(code, "ALREADY_REFUNDED"))
	{
		LogMessage("store.consume.undelivered refused for %N: %s", client, code);
	}
}
