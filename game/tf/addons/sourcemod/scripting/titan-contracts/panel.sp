// titan-contracts: side panel block (legacy titan/panel.sp job stats block,
// setting `jobStats`), drawn by titan-hud (optional) through TitanHud_SetPanelLine.

#define PANEL_OWNER "contracts"
#define PANEL_ORDER 100

void Panel_Refresh(int client)
{
	if (!g_bHud || !Contracts_IsHuman(client))
	{
		return;
	}
	if (!g_Contract[client].active || !Contracts_Setting(client, "jobStats"))
	{
		TitanHud_ClearPanel(client, PANEL_OWNER);
		return;
	}
	char text[768], stars[32], objective[128];
	Objective_Stars(g_Contract[client].level, stars, sizeof(stars));
	// Name, giver and the objective as the website words it (#981); every
	// block ends in one blank line, so the blocks below it stand apart (#889).
	Format_Objective(client, objective, sizeof(objective));
	if (objective[0] != '\0')
	{
		StrCat(objective, sizeof(objective), "\n");
	}
	if (g_Contract[client].status == CONTRACT_STATUS_COMPLETE)
	{
		Format(text, sizeof(text), "%s %s\n%s\n%s \n[ READY TO TURN IN ]\n \n", g_Contract[client].name, stars, g_Contract[client].author, objective);
	}
	else if (g_Contract[client].status == CONTRACT_STATUS_TURNING_IN)
	{
		Format(text, sizeof(text), "%s %s\n%s\n%s \n[ TURNING IN... ]\n \n", g_Contract[client].name, stars, g_Contract[client].author, objective);
	}
	else
	{
		int left = Format_SecondsLeft(client);
		bool overdue = left <= 0;
		char time[32], expected[96], progress[160], bar[160];
		Objective_TimeToString(overdue ? -left : left, time, sizeof(time));
		Format_Expected(client, overdue, false, expected, sizeof(expected));
		Format_Progress(client, progress, sizeof(progress), bar, sizeof(bar));
		Format(text, sizeof(text), "%s %s\n%s\n%s \n%s%s\n%s\n \n%s%s\n \n", g_Contract[client].name, stars, g_Contract[client].author,
			objective, overdue ? "Overdue " : "", time, expected, progress, bar);
	}
	TitanHud_SetPanelLine(client, PANEL_OWNER, PANEL_ORDER, text);
}
