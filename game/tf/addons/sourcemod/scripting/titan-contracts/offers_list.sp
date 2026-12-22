// titan-contracts: the limited timed contract offers (legacy
// titan/contract/contracker_limited.sp). Offers come from GET /contracts/offers
// (grouped by contract, authors). It is the same for every player, so it is kept
// here in memory and the menus draw from it at once; a view older than
// CONTRACT_OFFERS_FRESH asks again in the background and redraws the open menu if
// the answer changed (#41). One contract's detail and confirm menu: offers.sp.

/* ------------------------------- offers memory ------------------------------ */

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

/** Precache the accept voice lines of the offered contracts before anyone accepts (#328). */
static void Offers_LearnSounds(JSONArray offers)
{
	char sound[CONTRACT_SOUND_MAX];
	for (int i = 0; offers != null && i < offers.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(offers.Get(i));
		if (row == null)
		{
			continue;
		}
		if (row.HasKey("acceptSound") && row.GetString("acceptSound", sound, sizeof(sound)))
		{
			Contracts_LearnAcceptSound(sound);
		}
		delete row;
	}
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
		Offers_LearnSounds(offers);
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

/** OnPluginEnd: free the memory. */
void Offers_Free()
{
	delete s_Authors;
	delete s_Offers;
	s_bHaveOffers = false;
	Offers_FreeDetails();
}

/* ---------------------------------- authors --------------------------------- */

void Offers_Authors(int client)
{
	Offers_Open(client, CONTRACT_VIEW_AUTHORS, "Loading Contracts", GetEngineTime());
}

static void Offers_DrawAuthors(int client, bool quiet)
{
	Menu menu = new Menu(Offers_AuthorsHandler);
	Titan_MenuTitle(menu, "ConTracker -> Limited Timed Contracts\n \n");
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
	Titan_MenuTitle(menu, "ConTracker -> Limited Timed Contracts -> %s\n \n", g_sAuthor[client]);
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

/* --------------------------------- tutorial -------------------------------- */

void Offers_Tutorial(int client)
{
	EmitSoundToClient(client, SND_CYOA_OPEN);
	Panel panel = new Panel();
	Titan_PanelTitle(panel, "ConTracker -> Tutorial: Limited Timed Contracts\n \n");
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
