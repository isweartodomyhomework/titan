// titan-contracts: limited timed contracts (legacy titan/contract/contracker_limited.sp,
// the confirm menu of accept.sp). Offers come from GET /contracts/offers (grouped
// by contract, authors) and GET /contracts/offers/:contractId (objectives and
// rewards). Both are the same for every player, so they are kept here in memory
// and the menus draw from it at once; a view older than CONTRACT_OFFERS_FRESH asks
// again in the background and redraws the open menu if the answer changed (#41).

/* ------------------------------- offers memory ------------------------------ */

#define OFFERS_DETAILS_MAX 64
/** Details asked ahead when a list opens (one menu page). */
#define OFFERS_PREFETCH 7

static const char s_ViewNames[][] = { "contract", "contract", "contract-offers", "contract-list", "contract-detail" };

static JSONArray s_Authors;    // last good /contracts/offers "authors" (owned), null = none
static JSONArray s_Offers;     // its "offers" (owned), null = none
static int s_iTotal;           // its "total"
static int s_iOffersHash;      // what its rows say, to tell a changed answer
static bool s_bHaveOffers;     // a good answer is in memory
static float s_fOffersAt;      // GetEngineTime() of that answer
static float s_fOffersAsked;   // a request in flight since, 0.0 = none
static bool s_bOffersAgain;    // a live answer was wanted while one was in flight

/** One /contracts/offers/:contractId answer (s_Details, by contractId). */
enum struct OfferDetail
{
	JSONObject json;  // own copy; null = not on the market (or not answered yet)
	int hash;
	float at;         // answered at (GetEngineTime), 0.0 = nothing to show yet
	float asked;      // in flight since, 0.0 = none
}

static StringMap s_Details;

static int Offers_Hash(int hash, const char[] text)
{
	for (int i = 0; text[i] != '\0'; i++)
	{
		hash = hash * 31 + text[i];
	}
	return hash;
}

static int Offers_HashRows(JSONArray offers, int total)
{
	int hash = total;
	char text[48];
	for (int i = 0; offers != null && i < offers.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(offers.Get(i));
		if (row == null)
		{
			continue;
		}
		text[0] = '\0';
		row.GetString("offerId", text, sizeof(text));
		hash = Offers_Hash(hash, text);
		text[0] = '\0';
		row.GetString("contractId", text, sizeof(text));
		hash = Offers_Hash(hash, text);
		hash = hash * 31 + row.GetInt("available");
		delete row;
	}
	return hash;
}

/**
 * Ask /contracts/offers in the background when memory is missing or older than
 * CONTRACT_OFFERS_FRESH. live: skip every cache (an accept just changed it).
 */
void Offers_Revalidate(bool live = false)
{
	if (!g_bApi)
	{
		return;
	}
	float now = GetEngineTime();
	if (s_fOffersAsked > 0.0 && now - s_fOffersAsked < CONTRACT_REQUEST_TIMEOUT)
	{
		s_bOffersAgain = s_bOffersAgain || live;
		return;
	}
	if (!live && s_bHaveOffers && now - s_fOffersAt < float(CONTRACT_OFFERS_FRESH))
	{
		return;
	}
	s_fOffersAsked = now;
	TitanAPI_Get("/contracts/offers", null, Offers_OnFetched, 0, CONTRACT_OFFERS_CACHE, 0, live ? 0 : CONTRACT_OFFERS_FRESH);
}

public void Offers_OnFetched(int httpStatus, JSON body, const char[] error, any data)
{
	if (s_fOffersAsked > 0.0)
	{
		TitanPerf_Log("contract", "bg", s_fOffersAsked);
	}
	s_fOffersAsked = 0.0;
	bool changed = false;
	if (httpStatus == 200 && body != null)
	{
		// Get() hands out owned references: kept until the next good answer.
		JSONObject root = view_as<JSONObject>(body);
		JSONArray offers = root.HasKey("offers") ? view_as<JSONArray>(root.Get("offers")) : null;
		int total = root.HasKey("total") ? root.GetInt("total") : 0;
		int hash = Offers_HashRows(offers, total);
		changed = !s_bHaveOffers || hash != s_iOffersHash;
		delete s_Authors;
		delete s_Offers;
		s_Authors = root.HasKey("authors") ? view_as<JSONArray>(root.Get("authors")) : null;
		s_Offers = offers;
		s_iTotal = total;
		s_iOffersHash = hash;
		s_bHaveOffers = true;
		s_fOffersAt = GetEngineTime();
	}
	// A failed answer keeps the last good one; players who waited see it, or the empty menus as before.
	for (int client = 1; client <= MaxClients; client++)
	{
		int view = g_iWaiting[client];
		if (view >= CONTRACT_VIEW_MAIN && view <= CONTRACT_VIEW_LIST)
		{
			g_iWaiting[client] = CONTRACT_VIEW_NONE;
			if (Titan_HideLoading(client))
			{
				Offers_Draw(client, view, false);
				TitanPerf_Log(s_ViewNames[view], "api", g_fWaitingAt[client]);
			}
		}
		else if (changed && g_hShown[client] != null && g_iShown[client] >= CONTRACT_VIEW_MAIN && g_iShown[client] <= CONTRACT_VIEW_LIST)
		{
			Offers_Draw(client, g_iShown[client], true);
		}
	}
	if (s_bOffersAgain)
	{
		s_bOffersAgain = false;
		Offers_Revalidate(true);
	}
}

/** Show an offer view from memory; only when nothing is in memory yet wait for the first answer. */
void Offers_Open(int client, int view, const char[] loading, float started)
{
	if (!s_bHaveOffers && g_bApi)
	{
		g_iWaiting[client] = view;
		g_fWaitingAt[client] = started;
		Titan_ShowLoading(client, loading);
		Offers_Revalidate();
		return;
	}
	g_iWaiting[client] = CONTRACT_VIEW_NONE;
	Titan_ResetLoading(client);
	Offers_Draw(client, view, false);
	TitanPerf_Log(s_ViewNames[view], "cache", started);
	Offers_Revalidate();
}

/** quiet: a background redraw of the open menu (no sound). */
static void Offers_Draw(int client, int view, bool quiet)
{
	if (view == CONTRACT_VIEW_MAIN)
	{
		ConTracker_Main(client, s_iTotal, quiet);
	}
	else if (view == CONTRACT_VIEW_AUTHORS)
	{
		Offers_DrawAuthors(client, quiet);
	}
	else if (view == CONTRACT_VIEW_LIST)
	{
		Offers_DrawList(client, quiet);
	}
}

/**
 * An offer view is on screen (call after its Display succeeded). Callers keep
 * `menu.Display` themselves: leak-check only accepts that hand-off.
 */
void Offers_Shown(int client, Menu menu, int view)
{
	g_hShown[client] = menu;
	g_iShown[client] = view;
}

/** MenuAction_End of an offer view (it has no client): forget it. */
void Offers_Closed(Menu menu)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_hShown[client] == menu)
		{
			g_hShown[client] = null;
			g_iShown[client] = CONTRACT_VIEW_NONE;
		}
	}
}

static void Offers_ClearDetails()
{
	if (s_Details == null)
	{
		return;
	}
	StringMapSnapshot keys = s_Details.Snapshot();
	char contractId[32];
	OfferDetail entry;
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, contractId, sizeof(contractId));
		if (s_Details.GetArray(contractId, entry, sizeof(entry)))
		{
			delete entry.json;
		}
	}
	delete keys;
	s_Details.Clear();
}

/** OnPluginEnd: free the memory. */
void Offers_Free()
{
	delete s_Authors;
	delete s_Offers;
	s_bHaveOffers = false;
	Offers_ClearDetails();
	delete s_Details;
}

/* ---------------------------------- authors --------------------------------- */

void Offers_Authors(int client)
{
	Offers_Open(client, CONTRACT_VIEW_AUTHORS, "Loading Contracts", GetEngineTime());
}

static void Offers_DrawAuthors(int client, bool quiet)
{
	Menu menu = new Menu(Offers_AuthorsHandler);
	menu.SetTitle("ConTracker -> Limited Timed Contracts\n \n");
	if (!quiet)
	{
		EmitSoundToClient(client, SND_CYOA_OPEN);
	}
	JSONArray authors = s_Authors;
	if (authors != null && authors.Length > 0)
	{
		menu.AddItem("#tutorial", "Tutorial: What Are Limited Contracts?");
		char author[64], line[96];
		for (int i = 0; i < authors.Length; i++)
		{
			JSONObject row = view_as<JSONObject>(authors.Get(i));
			if (row == null)
			{
				continue;
			}
			row.GetString("author", author, sizeof(author));
			TitanAPI_SanitizeRemoteText(author, sizeof(author));
			int count = row.GetInt("count");
			if (count > 1)
			{
				Format(line, sizeof(line), "%s (x%d)", author, count);
			}
			else
			{
				strcopy(line, sizeof(line), author);
			}
			menu.AddItem(author, line);
			delete row;
		}
	}
	else
	{
		menu.AddItem("", "There are no contracts available right now.\n    Check back later.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	if (menu.Display(client, MENU_TIME_FOREVER))
	{
		Offers_Shown(client, menu, CONTRACT_VIEW_AUTHORS);
	}
}

public int Offers_AuthorsHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char item[64];
		menu.GetItem(param, item, sizeof(item));
		if (StrEqual(item, "#tutorial"))
		{
			Offers_Tutorial(client);
		}
		else
		{
			strcopy(g_sAuthor[client], sizeof(g_sAuthor[]), item);
			Offers_List(client);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		ConTracker_Open(client);
	}
	else if (action == MenuAction_End)
	{
		Offers_Closed(menu);
		delete menu;
	}
	return 0;
}

/* ------------------------------ offers by author ---------------------------- */

void Offers_List(int client)
{
	Offers_Open(client, CONTRACT_VIEW_LIST, "Listing Contracts", GetEngineTime());
}

static void Offers_DrawList(int client, bool quiet)
{
	Menu menu = new Menu(Offers_ListHandler);
	menu.SetTitle("ConTracker -> Limited Timed Contracts -> %s\n \n", g_sAuthor[client]);
	if (!quiet)
	{
		EmitSoundToClient(client, SND_CYOA_OPEN);
	}
	JSONArray offers = s_Offers;
	int prefetched = 0;
	char author[64], name[96], id[32], stars[32], line[160], rank[24], stamp[8];
	for (int i = 0; offers != null && i < offers.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(offers.Get(i));
		if (row == null)
		{
			continue;
		}
		row.GetString("author", author, sizeof(author));
		TitanAPI_SanitizeRemoteText(author, sizeof(author));
		if (StrEqual(author, g_sAuthor[client]))
		{
			row.GetString("contractId", id, sizeof(id));
			row.GetString("name", name, sizeof(name));
			TitanAPI_SanitizeRemoteText(name, sizeof(name));
			Objective_Stars(row.GetInt("level"), stars, sizeof(stars));
			if (Format_Rank(row, rank, sizeof(rank), stamp, sizeof(stamp)))
			{
				Format(name, sizeof(name), "[%s] %s", stamp, name);
			}
			int available = row.GetInt("available");
			if (available > 1)
			{
				Format(line, sizeof(line), "%s %s (x%d Available)", stars, name, available);
			}
			else
			{
				Format(line, sizeof(line), "%s %s", stars, name);
			}
			menu.AddItem(id, line);
			// The player picks one of these next: have its detail in memory by then.
			if (prefetched < OFFERS_PREFETCH)
			{
				Offers_FetchDetail(id);
				prefetched++;
			}
		}
		delete row;
	}
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "There are no contracts available right now.\n    Check back later.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	if (menu.Display(client, MENU_TIME_FOREVER))
	{
		Offers_Shown(client, menu, CONTRACT_VIEW_LIST);
	}
}

public int Offers_ListHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		menu.GetItem(param, g_sDetailContract[client], sizeof(g_sDetailContract[]));
		Offers_Detail(client);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Offers_Authors(client);
	}
	else if (action == MenuAction_End)
	{
		Offers_Closed(menu);
		delete menu;
	}
	return 0;
}

/* ---------------------------------- detail ---------------------------------- */

/** From memory when this contract was answered before (prefetched by the list), else wait as before. */
void Offers_Detail(int client)
{
	float started = GetEngineTime();
	OfferDetail entry;
	if (s_Details != null && s_Details.GetArray(g_sDetailContract[client], entry, sizeof(entry)) && entry.at > 0.0)
	{
		g_iWaiting[client] = CONTRACT_VIEW_NONE;
		Titan_ResetLoading(client);
		Offers_DrawDetail(client, entry.json, false);
		TitanPerf_Log("contract-detail", "cache", started);
		Offers_FetchDetail(g_sDetailContract[client]);
		return;
	}
	if (!g_bApi)
	{
		Offers_DrawDetail(client, null, false);
		return;
	}
	g_iWaiting[client] = CONTRACT_VIEW_DETAIL;
	g_fWaitingAt[client] = started;
	Titan_ShowLoading(client, "Loading Contract");
	Offers_FetchDetail(g_sDetailContract[client]);
}

/** Ask one contract's detail in the background unless it is fresh or already asked. */
static void Offers_FetchDetail(const char[] contractId)
{
	if (!g_bApi || contractId[0] == '\0')
	{
		return;
	}
	if (s_Details == null)
	{
		s_Details = new StringMap();
	}
	OfferDetail entry;
	float now = GetEngineTime();
	if (s_Details.GetArray(contractId, entry, sizeof(entry)))
	{
		if ((entry.asked > 0.0 && now - entry.asked < CONTRACT_REQUEST_TIMEOUT)
			|| (entry.at > 0.0 && now - entry.at < float(CONTRACT_OFFERS_FRESH)))
		{
			return;
		}
	}
	else
	{
		if (s_Details.Size >= OFFERS_DETAILS_MAX)
		{
			Offers_ClearDetails(); // contracts come and go: start over rather than grow
		}
		entry.json = null;
		entry.hash = 0;
		entry.at = 0.0;
	}
	entry.asked = now;
	s_Details.SetArray(contractId, entry, sizeof(entry));
	DataPack pack = new DataPack();
	pack.WriteString(contractId);
	char path[64];
	Format(path, sizeof(path), "/contracts/offers/%s", contractId);
	TitanAPI_Get(path, null, Offers_OnDetail, pack, CONTRACT_OFFERS_CACHE, 0, CONTRACT_OFFERS_FRESH);
}

public void Offers_OnDetail(int httpStatus, JSON body, const char[] error, any data)
{
	DataPack pack = view_as<DataPack>(data);
	pack.Reset();
	char contractId[32];
	pack.ReadString(contractId, sizeof(contractId));
	delete pack;
	if (s_Details == null)
	{
		s_Details = new StringMap();
	}
	OfferDetail entry;
	if (!s_Details.GetArray(contractId, entry, sizeof(entry)))
	{
		entry.json = null;
		entry.hash = 0;
		entry.at = 0.0;
		entry.asked = 0.0;
	}
	if (entry.asked > 0.0)
	{
		TitanPerf_Log("contract-detail", "bg", entry.asked);
	}
	entry.asked = 0.0;
	// What the players see: this answer, or null = "not available right now" (as before).
	JSONObject detail = null;
	bool changed = false;
	if (httpStatus == 200 && body != null)
	{
		detail = view_as<JSONObject>(body);
		// Own copy (the body is titan-api's), hashed to tell a changed answer.
		static char s_Json[16384];
		JSONObject copy = null;
		int hash = 0;
		if (body.ToString(s_Json, sizeof(s_Json), JSON_COMPACT | JSON_SORT_KEYS))
		{
			hash = Offers_Hash(0, s_Json);
			copy = JSONObject.FromString(s_Json);
		}
		changed = entry.json == null || hash != entry.hash;
		delete entry.json;
		entry.json = copy;
		entry.hash = hash;
		entry.at = copy != null ? GetEngineTime() : 0.0;
	}
	else if (httpStatus >= 400 && httpStatus < 500)
	{
		// Gone from the market: remembered, so the menu says so at once.
		changed = entry.json != null;
		delete entry.json;
		entry.hash = 0;
		entry.at = GetEngineTime();
	}
	else
	{
		detail = entry.json; // offline: the last answer, if any
	}
	s_Details.SetArray(contractId, entry, sizeof(entry));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!StrEqual(g_sDetailContract[client], contractId))
		{
			continue;
		}
		if (g_iWaiting[client] == CONTRACT_VIEW_DETAIL)
		{
			g_iWaiting[client] = CONTRACT_VIEW_NONE;
			if (Titan_HideLoading(client))
			{
				Offers_DrawDetail(client, detail, false);
				TitanPerf_Log("contract-detail", "api", g_fWaitingAt[client]);
			}
		}
		else if (changed && g_hShown[client] != null && g_iShown[client] == CONTRACT_VIEW_DETAIL)
		{
			Offers_DrawDetail(client, detail, true);
		}
	}
}

static void Offers_Block(JSONObject detail, const char[] key, bool score, char[] out, int maxlen)
{
	out[0] = '\0';
	JSONArray list = detail.HasKey(key) ? view_as<JSONArray>(detail.Get(key)) : null;
	char text[128], number[16];
	for (int i = 0; list != null && i < list.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		if (StrEqual(key, "tasks"))
		{
			row.GetString("name", text, sizeof(text));
			TitanAPI_SanitizeRemoteText(text, sizeof(text));
			Objective_Number(row.GetInt("goal"), number, sizeof(number));
			Format(out, maxlen, score ? "%s%s   ∟ %s +%s CP" : "%s%s   ∟ %s (%s)", out, out[0] == '\0' ? "" : "\n", text, number);
		}
		else
		{
			row.GetString("label", text, sizeof(text));
			TitanAPI_SanitizeRemoteText(text, sizeof(text));
			Format(out, maxlen, "%s%s   ∟ %s", out, out[0] == '\0' ? "" : "\n", text);
		}
		delete row;
	}
	delete list;
}

/** detail: the answer (memory or a callback body); null = not available. quiet: background redraw. */
static void Offers_DrawDetail(int client, JSONObject detail, bool quiet)
{
	Menu menu = new Menu(Offers_DetailHandler);
	if (!quiet)
	{
		EmitSoundToClient(client, SND_QUEST_ALERT);
	}
	if (detail == null)
	{
		menu.SetTitle("Contract Details\n \n");
		menu.AddItem("", "This contract is not available right now.\n    Check back later.");
		menu.ExitBackButton = true;
		if (menu.Display(client, MENU_TIME_FOREVER))
		{
			Offers_Shown(client, menu, CONTRACT_VIEW_DETAIL);
		}
		return;
	}
	char name[96], description[192], author[64], stars[32], expires[32], offerId[32];
	detail.GetString("name", name, sizeof(name));
	detail.GetString("description", description, sizeof(description));
	detail.GetString("author", author, sizeof(author));
	detail.GetString("offerId", offerId, sizeof(offerId));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	TitanAPI_SanitizeRemoteText(description, sizeof(description));
	TitanAPI_SanitizeRemoteText(author, sizeof(author));
	Objective_Stars(detail.GetInt("level"), stars, sizeof(stars));
	Objective_TimeToString(detail.GetInt("expiresAt") - Contracts_Now(), expires, sizeof(expires));
	// Class contracts: the rank and what it takes (staff tune it on the site).
	char rank[24], stamp[8], requirement[96], rankBlock[160];
	rankBlock[0] = '\0';
	if (Format_Rank(detail, rank, sizeof(rank), stamp, sizeof(stamp)))
	{
		requirement[0] = '\0';
		if (detail.HasKey("rankRequirement") && !detail.IsNull("rankRequirement"))
		{
			detail.GetString("rankRequirement", requirement, sizeof(requirement));
			TitanAPI_SanitizeRemoteText(requirement, sizeof(requirement));
		}
		Format(rankBlock, sizeof(rankBlock), "Rank\n%s%s%s\n \n", rank, requirement[0] == '\0' ? "" : "\n", requirement);
	}
	menu.SetTitle("%s\n \n%s\n- %s\n \n%sDifficulty\n%s\n \nExpires In\n%s\n \n", name, description, author, rankBlock, stars, expires);

	char kind[16], block[1024], text[1100];
	detail.GetString("kind", kind, sizeof(kind));
	bool score = StrEqual(kind, "score");
	Offers_Block(detail, "tasks", score, block, sizeof(block));
	if (score)
	{
		char goal[16];
		Objective_Number(detail.GetInt("goal"), goal, sizeof(goal));
		Format(text, sizeof(text), "Scoring Objectives (0/%s CP)\n%s\n \n", goal, block);
	}
	else
	{
		Format(text, sizeof(text), "Objectives\n%s\n \n", block);
	}
	menu.AddItem("", text, ITEMDRAW_DISABLED);

	Offers_Block(detail, "rewards", false, block, sizeof(block));
	Format(text, sizeof(text), "Rewards\n%s\n \n", block[0] == '\0' ? "   There are no rewards." : block);
	menu.AddItem("", text, ITEMDRAW_DISABLED);

	int timeLimit = detail.GetInt("timeLimit");
	char end[32], due[32], line[256];
	FormatTime(end, sizeof(end), "%a %I:%M %p", GetTime() + timeLimit);
	Objective_TimeToString(timeLimit, due, sizeof(due));
	bool busy = g_Contract[client].active;
	Format(line, sizeof(line), "Activate Contract%s\n   Due %s if taken now\n   (%s to finish)\n \n   *based on the server local time", busy ? " (already on a contract!)" : "", end, due);
	char info[72];
	Format(info, sizeof(info), "%s|%s", g_sDetailContract[client], offerId);
	menu.AddItem(info, line, busy ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	menu.ExitBackButton = true;
	if (menu.Display(client, MENU_TIME_FOREVER))
	{
		Offers_Shown(client, menu, CONTRACT_VIEW_DETAIL);
	}
}

public int Offers_DetailHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[72];
		menu.GetItem(param, info, sizeof(info));
		if (info[0] != '\0')
		{
			Offers_Confirm(client, info);
		}
		else
		{
			Offers_List(client);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Offers_List(client);
	}
	else if (action == MenuAction_End)
	{
		Offers_Closed(menu);
		delete menu;
	}
	return 0;
}

/** Legacy ConTracker_ViewLimitedTimedContracts_DetailActions. */
void Offers_Confirm(int client, const char[] info)
{
	Menu menu = new Menu(Offers_ConfirmHandler);
	menu.SetTitle("Are you sure you want to activate this contract?\n \n");
	EmitSoundToClient(client, SND_CYOA_OPEN);
	char line[256], charge[16];
	Titan_FormatCredits(RoundFloat(CONTRACT_OVERDUE_CHARGE * 100.0), charge, sizeof(charge));
	Format(line, sizeof(line), "Activate Contract & Confirm\n  - Reduced rewards for late completion\n  - Penalty charges for cancelling the contract\n  - %s++ base charge 2 days after due\n \n", charge);
	menu.AddItem(info, line);
	menu.AddItem("Cancel", "Cancel");
	menu.ExitBackButton = false;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Offers_ConfirmHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[72];
		menu.GetItem(param, info, sizeof(info));
		if (param == 0)
		{
			char parts[2][32];
			ExplodeString(info, "|", parts, sizeof(parts), sizeof(parts[]));
			Actions_Accept(client, parts[0], parts[1]);
		}
		else
		{
			Offers_List(client);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/* --------------------------------- tutorial -------------------------------- */

void Offers_Tutorial(int client)
{
	EmitSoundToClient(client, SND_CYOA_OPEN);
	Panel panel = new Panel();
	panel.SetTitle("ConTracker -> Tutorial: Limited Timed Contracts\n \n");
	panel.DrawItem("Supply and Demand\nThese contracts are offered to everyone in the world.\nFirst come, first served. When someone claims a contract,\nthe contract is removed from the global market.\n \nSome contracts are super rare and only appear once\nin very long periods of interval.\n \n");
	panel.DrawItem("Be on Time\nYou must complete these contracts on time. Late\ncompletions result in reduction of rewards. Cancelling\ncontracts will incur a penalty charge.\n \n");
	panel.DrawItem("Go Back");
	panel.DrawItem(" ", ITEMDRAW_SPACER);
	for (int i = 0; i < 5; i++)
	{
		panel.DrawItem(" ", ITEMDRAW_NOTEXT);
	}
	panel.DrawItem("Close ConTracker", ITEMDRAW_CONTROL);
	panel.Send(client, Offers_TutorialHandler, MENU_TIME_FOREVER);
	delete panel;
}

public int Offers_TutorialHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		if (param == 3)
		{
			Offers_Authors(client);
		}
		else if (param != 10)
		{
			Offers_Tutorial(client);
		}
	}
	return 0;
}
