// Shared look of the titan in-game menus (titantf/titan#906): one header
// format and fixed keys on paged panels, so !help, !today, the ConTracker and
// !commands read the same. TF2 draws SourceMod menus as radio menus: keys 1-7
// are items, 8 goes back, 9 to the next page, 0 closes.
//
// Header: "Path -> Of -> Screen" on the first line and an optional one-line
// subtitle. The options start on the next line: TF2 already ends the title
// with a line break, so a title that ends in "\n" or "\n \n" shows an empty
// line above the options (#1325). Every titan menu and panel sets its title
// with Titan_MenuTitle / Titan_PanelTitle, which drop that trailing blank.
// Menus whose Back has a parent set ExitBackButton and send
// MenuCancel_ExitBack there (top-level menus: !today).
#if defined _titan_menu_included
 #endinput
#endif
#define _titan_menu_included

#include <sourcemod>

#define TITAN_MENU_KEY_BACK 8
#define TITAN_MENU_KEY_NEXT 9
#define TITAN_MENU_KEY_EXIT 10
/** Items a page panel holds above its Back / Next / Exit keys. */
#define TITAN_MENU_PAGE_ITEMS 7

/** Room for a formatted menu title (SourceMod caps the whole menu at 512 bytes). */
#define TITAN_MENU_TITLE_LEN 1024

/**
 * Drop the line breaks and spacer lines at the end of a title (#1325). Blank
 * lines inside a multi-line title stay; only the gap above the options goes.
 */
stock void TitanMenu_TrimTitle(char[] title)
{
	int len = strlen(title);
	while (len > 0 && (title[len - 1] == '\n' || title[len - 1] == '\r' || title[len - 1] == ' '))
	{
		title[--len] = '\0';
	}
}

/** menu.SetTitle for every titan menu: formats like SetTitle, without a blank line above the options. */
stock void Titan_MenuTitle(Menu menu, const char[] format, any...)
{
	char title[TITAN_MENU_TITLE_LEN];
	VFormat(title, sizeof(title), format, 3);
	TitanMenu_TrimTitle(title);
	menu.SetTitle("%s", title);
}

/** panel.SetTitle for every titan panel: the text as is, without a blank line under it. */
stock void Titan_PanelTitle(Panel panel, const char[] text)
{
	char title[TITAN_MENU_TITLE_LEN];
	strcopy(title, sizeof(title), text);
	TitanMenu_TrimTitle(title);
	panel.SetTitle(title);
}

/** The shared header: "path\nsubtitle", or "path" without a subtitle. */
stock void TitanMenu_Header(char[] out, int maxlen, const char[] path, const char[] subtitle = "")
{
	if (subtitle[0] != '\0')
	{
		FormatEx(out, maxlen, "%s\n%s", path, subtitle);
	}
	else
	{
		FormatEx(out, maxlen, "%s", path);
	}
}

/** Give `menu` the shared header. */
stock void TitanMenu_SetTitle(Menu menu, const char[] path, const char[] subtitle = "")
{
	char title[512];
	TitanMenu_Header(title, sizeof(title), path, subtitle);
	Titan_MenuTitle(menu, "%s", title);
}

/**
 * A one-screen page: the shared header with "Page n of m" as its subtitle
 * when there is more than one page. Draw text and up to TITAN_MENU_PAGE_ITEMS
 * items, then TitanMenu_PageEnd. The caller sends and deletes the panel.
 */
stock Panel TitanMenu_Page(const char[] path, int page = 0, int pages = 0)
{
	Panel panel = new Panel();
	char title[192], counter[24];
	counter[0] = '\0';
	if (pages > 1)
	{
		FormatEx(counter, sizeof(counter), "Page %d of %d", page, pages);
	}
	TitanMenu_Header(title, sizeof(title), path, counter);
	Titan_PanelTitle(panel, title);
	return panel;
}

/** Close a page: a blank line, then 8 Back (when there is a parent), 9 Next (when there is a next page) and 0 Exit. */
stock void TitanMenu_PageEnd(Panel panel, bool back, bool next)
{
	panel.DrawText(" ");
	if (back)
	{
		panel.CurrentKey = TITAN_MENU_KEY_BACK;
		panel.DrawItem("Back", ITEMDRAW_CONTROL);
	}
	if (next)
	{
		panel.CurrentKey = TITAN_MENU_KEY_NEXT;
		panel.DrawItem("Next", ITEMDRAW_CONTROL);
	}
	panel.CurrentKey = TITAN_MENU_KEY_EXIT;
	panel.DrawItem("Exit", ITEMDRAW_CONTROL);
}
