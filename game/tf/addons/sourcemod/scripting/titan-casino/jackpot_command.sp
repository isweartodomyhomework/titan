// titan-casino: !jackpot and the jackpot menu entry (legacy titan/casino/jackpot.sp).
// Every answer to a deposit command is local (the round kept in memory by
// jackpot.sp, the player's credits); only the escrowed deposit itself
// (Jackpot_Deposit) waits on the server.

public Action Command_Jackpot(int client, int args)
{
	Action gate;
	if (!TitanArcade_Command(client, gate))
	{
		return gate;
	}
	char amount[32];
	GetCmdArgString(amount, sizeof(amount));
	Jackpot_Command(client, amount);
	return Plugin_Handled;
}

void Jackpot_Command(int client, const char[] amount)
{
	if (!Casino_IsHuman(client))
	{
		return;
	}
	// Every answer below is local; only the deposit itself waits on the server.
	float startedAt = GetEngineTime();
	bool sent = false;
	int left = Casino_MapTimeLeft();
	int mine = Jackpot_DepositOf(client);
	int cents = 0;
	char money[24];
	if (left <= 1 && left > 0)
	{
		Casino_Reply(client, "Jackpot is no longer available. Please wait for the next map.");
	}
	else if (Jackpot_IsDrawing())
	{
		Casino_Reply(client, "The previous round has ended and the server is currently picking a winner. Please wait for the next round.");
	}
	else if (mine > 0)
	{
		Casino_Money(mine, money, sizeof(money));
		Casino_Reply(client, "You're already in! You entered with %s$%s%s. You have a %.2f%% chance of winning the jackpot.", CASINO_BLUE, money, CASINO_WHITE, Jackpot_Chance(mine));
	}
	else if (Jackpot_IsDepositPending(client))
	{
		Casino_Reply(client, "Your deposit is being processed…");
	}
	else if (!Casino_ParseCents(amount, cents) || cents < 10 || cents > 500000)
	{
		Casino_Reply(client, "You have entered an invalid amount. Please only enter numerals within $0.10 to $5000. (eg. !deposit 12.99)");
	}
	else if (cents > Casino_Credits(client))
	{
		Casino_Reply(client, "You do not have enough money to deposit that amount.");
	}
	else if (Casino_RequireOnline(client))
	{
		sent = Jackpot_Deposit(client, cents, startedAt);
	}
	TitanPerf_Log("jackpot", "cache", startedAt);
	if (sent)
	{
		// Instant feedback; the server still escrows the credits and answers in the result.
		Casino_Money(cents, money, sizeof(money));
		Casino_Reply(client, "Depositing %s$%s%s into the jackpot…", CASINO_BLUE, money, CASINO_WHITE);
	}
}
