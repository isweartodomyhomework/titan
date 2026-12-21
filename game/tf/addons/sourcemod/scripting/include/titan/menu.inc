// Shared look of the titan in-game menus (titantf/titan#906): one header
// format and fixed keys on paged panels, so !help, !today, the ConTracker and
// !commands read the same. TF2 draws SourceMod menus as radio menus: keys 1-7
// are items, 8 goes back, 9 to the next page, 0 closes.
//
// Header: "Path -> Of -> Screen" on the first line, an optional one-line
// subtitle, then one blank line. Menus whose Back has a parent set
// ExitBackButton and send MenuCancel_ExitBack there (top-level menus: !today).
#if defined _titan_menu_included
 #endinput
#endif
#define _titan_menu_included

#define TITAN_MENU_KEY_BACK 8
#define TITAN_MENU_KEY_NEXT 9
#define TITAN_MENU_KEY_EXIT 10
/** Items a page panel holds above its Back / Next / Exit keys. */
#define TITAN_MENU_PAGE_ITEMS 7

/** The shared header: "path\nsubtitle\n \n", or "path\n \n" without a subtitle. */
stock void TitanMenu_Header(char[] out, int maxlen, const char[] path, const char[] subtitle = "")
{
	if (subtitle[0] != '\0')
	{
		FormatEx(out, maxlen, "%s\n%s\n \n", path, subtitle);
	}
	else
	{
		FormatEx(out, maxlen, "%s\n \n", path);
	}
}

/** Give `menu` the shared header. */
stock void TitanMenu_SetTitle(Menu menu, const char[] path, const char[] subtitle = "")
{
	char title[512];
	TitanMenu_Header(title, sizeof(title), path, subtitle);
	menu.SetTitle("%s", title);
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
	panel.SetTitle(title);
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
