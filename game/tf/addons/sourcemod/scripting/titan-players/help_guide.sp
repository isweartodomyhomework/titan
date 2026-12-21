// titan-players: !help, the new-player guide (#1192) on the shared menu look
// (include/titan/menu.inc, #906). !help (and the welcome panel's Get Help)
// opens a hub of five one-screen pages, What this is, Key commands, Game
// modes, Titan+ and Links, plus More help (help.sp: gems, voting, rank, maps,
// FAQ...). Each page has 8 Back to the hub, 9 Next and 0 Exit.
//
// Key commands lists Help_KeyAt (help_pure.sp) with the description each
// command registered: the text the docs' command list is generated from
// (scripts/game/docs-gen.ts), so the menu and /docs/commands say the same.
// A command no loaded plugin registers is left out (no dead entries).
//
// A player's first ever join (the Discord invite timer, discord.sp) also gets
// one chat line pointing to !help.
//
// On MvM, Game modes also turns titan-mvm's auto-upgrade (!autoupgrade, #817)
// on or off (#1302).

#include <titan/menu>

#define HELP_PAGES 5
#define HELP_ACTION_LEN 64

static const char g_sHelpPages[HELP_PAGES][] = { "What this is", "Key commands", "Game modes", "Titan+", "Links" };

static int s_HelpPage[MAXPLAYERS + 1];
/** What keys 1-7 of the page on screen do: "cmd:<command>", "run:<command>" (runs it, keeps the page), "site:<path>", "url:<url>" or "credit". */
static char s_HelpAction[MAXPLAYERS + 1][TITAN_MENU_PAGE_ITEMS][HELP_ACTION_LEN];
static int s_HelpActions[MAXPLAYERS + 1];

/** The hub: one entry per page, then More help. Back opens !today. */
void Help_Show(int client)
{
	if (!Players_IsHuman(client))
	{
		return;
	}
	Menu menu = new Menu(Menu_HelpHub, MENU_ACTIONS_DEFAULT | MenuAction_Cancel);
	TitanMenu_SetTitle(menu, "Help");
	char info[4];
	for (int i = 0; i < HELP_PAGES; i++)
	{
		IntToString(i, info, sizeof(info));
		menu.AddItem(info, g_sHelpPages[i]);
	}
	menu.AddItem("more", "More help");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_HelpHub(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[8];
			menu.GetItem(item, info, sizeof(info));
			if (StrEqual(info, "more"))
			{
				Help_ShowMore(client);
			}
			else
			{
				HelpGuide_Page(client, StringToInt(info));
			}
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack)
			{
				Today_Show(client);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

/** Page `page` (0 .. HELP_PAGES - 1) of the guide. */
void HelpGuide_Page(int client, int page)
{
	if (!Players_IsHuman(client) || page < 0 || page >= HELP_PAGES)
	{
		return;
	}
	char path[48];
	Format(path, sizeof(path), "Help -> %s", g_sHelpPages[page]);
	Panel panel = TitanMenu_Page(path, page + 1, HELP_PAGES);
	s_HelpPage[client] = page;
	s_HelpActions[client] = 0;
	switch (page)
	{
		case 0: HelpGuide_About(client, panel);
		case 1: HelpGuide_Commands(client, panel);
		case 2: HelpGuide_Modes(client, panel);
		case 3: HelpGuide_Plus(client, panel);
		case 4: HelpGuide_Links(client, panel);
	}
	TitanMenu_PageEnd(panel, true, page + 1 < HELP_PAGES);
	panel.Send(client, Panel_HelpGuide, MENU_TIME_FOREVER);
	delete panel;
}

/** Draw item `label` (the next key, 1-7) that runs `action` when picked. */
static void HelpGuide_Item(int client, Panel panel, const char[] label, const char[] action)
{
	int n = s_HelpActions[client];
	if (n >= TITAN_MENU_PAGE_ITEMS)
	{
		return;
	}
	strcopy(s_HelpAction[client][n], HELP_ACTION_LEN, action);
	s_HelpActions[client] = n + 1;
	panel.DrawItem(label);
}

static void HelpGuide_About(int client, Panel panel)
{
	panel.DrawText("titan.tf is a network of Team Fortress 2");
	panel.DrawText("community servers, running since 2015.");
	panel.DrawText(" ");
	panel.DrawText("Play to earn XP, levels, credits and items.");
	panel.DrawText("Your settings, loadout and credits are saved");
	panel.DrawText("to your Steam account, on every Titan server.");
	panel.DrawText(" ");
	panel.DrawText("titan.tf is not affiliated with Valve.");
	panel.DrawText(" ");
	HelpGuide_Item(client, panel, "Read the rules", "site:/rules");
}

static void HelpGuide_Commands(int client, Panel panel)
{
	panel.DrawText("Type one in chat, or pick it here.");
	panel.DrawText(" ");
	// One pass over every command the plugins registered: the description of each key command.
	char descriptions[TITAN_MENU_PAGE_ITEMS][96];
	bool found[TITAN_MENU_PAGE_ITEMS];
	char name[64];
	CommandIterator it = new CommandIterator();
	while (it.Next())
	{
		it.GetName(name, sizeof(name));
		int index = Help_KeyIndex(name);
		if (index >= 0 && index < TITAN_MENU_PAGE_ITEMS && !found[index])
		{
			it.GetDescription(descriptions[index], sizeof(descriptions[]));
			found[index] = true;
		}
	}
	delete it;
	char line[128], action[HELP_ACTION_LEN];
	for (int i = 0; i < Help_KeyCount() && i < TITAN_MENU_PAGE_ITEMS; i++)
	{
		if (!found[i])
		{
			continue;
		}
		Help_KeyAt(i, name, sizeof(name));
		Help_KeyLine(name, descriptions[i], line, sizeof(line));
		Format(action, sizeof(action), "cmd:%s", name);
		HelpGuide_Item(client, panel, line, action);
	}
}

static void HelpGuide_Modes(int client, Panel panel)
{
	char type[64], line[96];
	ConVar cv = FindConVar("sm_servertype");
	if (cv != null)
	{
		cv.GetString(type, sizeof(type));
	}
	if (type[0] != '\0')
	{
		Format(line, sizeof(line), "This server: %s", type);
		panel.DrawText(line);
		panel.DrawText(" ");
	}
	panel.DrawText("Mann vs. Machine: team up against waves");
	panel.DrawText("of robots and stop the bomb.");
	panel.DrawText("Machine Attacks: Titan's MvM campaign.");
	panel.DrawText("Attack on Teufort: MvM on TF2's normal maps.");
	panel.DrawText("x1000: every weapon's stats times 1000.");
	panel.DrawText(" ");
	// MvM auto-upgrade (titan-mvm, #817): picking it here turns it on or off, no typing (#1302).
	if (CommandExists("sm_autoupgrade") && Players_IsMvM())
	{
		HelpGuide_Item(client, panel, "Auto-upgrade on/off (!autoupgrade)", "run:sm_autoupgrade");
	}
	if (CommandExists("sm_hop"))
	{
		HelpGuide_Item(client, panel, "Other servers and modes (!hop)", "cmd:sm_hop");
	}
	char mode[HELP_MOD_LEN];
	if (Help_ActiveMod(mode, sizeof(mode)))
	{
		Format(line, sizeof(line), "About %s", mode);
		HelpGuide_Item(client, panel, line, "credit");
	}
}

static void HelpGuide_Plus(int client, Panel panel)
{
	if (g_Player[client].plus)
	{
		panel.DrawText("You have Titan+. Thank you!");
		panel.DrawText(" ");
	}
	panel.DrawText("Titan+ is a subscription with cosmetic");
	panel.DrawText("perks only: no advantage in game. Perks:");
	panel.DrawText("- A pink heart chat tag, Titan+ on your HUD");
	panel.DrawText("- +1 gem on every gem drop (2x gems)");
	panel.DrawText("- Your own chat tag (!tag) and trails");
	panel.DrawText("- Player skins, pets and respawn effects");
	panel.DrawText("Pay on the website or with TF2 keys.");
	panel.DrawText(" ");
	HelpGuide_Item(client, panel, g_Player[client].plus ? "Your Titan+ page" : "Get Titan+", "site:/plus");
}

static void HelpGuide_Links(int client, Panel panel)
{
	panel.DrawText("Pages open in the in-game browser.");
	panel.DrawText(" ");
	HelpGuide_Item(client, panel, "titan.tf", "site:/");
	char url[HELP_ACTION_LEN - 4], action[HELP_ACTION_LEN];
	Discord_GetUrl(url, sizeof(url));
	if (url[0] != '\0')
	{
		Format(action, sizeof(action), "url:%s", url);
		HelpGuide_Item(client, panel, "Discord", action);
	}
	HelpGuide_Item(client, panel, "All commands (docs)", "docs:/docs/commands");
	HelpGuide_Item(client, panel, "Rules", "site:/rules");
	HelpGuide_Item(client, panel, "Support", "site:/support");
}

public int Panel_HelpGuide(Menu menu, MenuAction action, int client, int key)
{
	if (action != MenuAction_Select || !Players_IsHuman(client))
	{
		return 0;
	}
	int page = s_HelpPage[client];
	if (key == TITAN_MENU_KEY_BACK)
	{
		Help_Show(client);
		return 0;
	}
	if (key == TITAN_MENU_KEY_NEXT)
	{
		HelpGuide_Page(client, page + 1);
		return 0;
	}
	if (key < 1 || key > s_HelpActions[client])
	{
		return 0; // 0 Exit
	}
	HelpGuide_Run(client, s_HelpAction[client][key - 1], page);
	return 0;
}

/** Run a page item. Commands open their own menu; links and the credit keep the page on screen. */
static void HelpGuide_Run(int client, const char[] action, int page)
{
	if (strncmp(action, "cmd:", 4) == 0)
	{
		FakeClientCommand(client, action[4]);
		return;
	}
	if (strncmp(action, "run:", 4) == 0)
	{
		FakeClientCommand(client, action[4]); // answers in chat; the page stays on screen
	}
	else if (strncmp(action, "site:", 5) == 0)
	{
		Motd_OpenSite(client, action[5]);
	}
	else if (strncmp(action, "docs:", 5) == 0)
	{
		char url[256];
		Motd_SiteUrl(action[5], url, sizeof(url));
		Motd_OpenUrl(client, url);
	}
	else if (strncmp(action, "url:", 4) == 0)
	{
		Motd_OpenUrl(client, action[4]);
	}
	else if (StrEqual(action, "credit"))
	{
		char mode[HELP_MOD_LEN], line[HELP_CREDIT_LEN];
		if (Help_ActiveMod(mode, sizeof(mode)) && Help_ModCredit(mode, line, sizeof(line)))
		{
			PrintToChat(client, "\x01%s%s", C_WHITE, line);
		}
	}
	HelpGuide_Page(client, page);
}

/** The first-join chat line (discord.sp calls it once, on a player's first ever join). */
void HelpGuide_FirstJoin(int client)
{
	PrintToChat(client, "%s New here? Type %s!help%s for a quick guide to the server.", CHAT_TAG, C_BLUE, C_WHITE);
}
