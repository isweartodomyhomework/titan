// titan-chat: chat tips for the bounties and the casino games (#185). The tip
// rotation (tips.sp) has %ARCADE% entries; each one shows the next tip below.
// A tip is skipped while the plugin with its command is not loaded on this
// server (CommandExists), and it goes only to players who see the casino at
// all: when the `arcade` flag is off for a player, <titan/arcade> hides the
// commands and the menu rows, and this hides the tips the same way
// (TitanArcade_Shown).

static const char g_sArcadeTipCommands[][] = { "sm_bounties", "sm_rps", "sm_coinflip", "sm_jackpot" };

static const char g_sArcadeTips[][] =
{
	"Tip | \x07FFFFFFType \x074BDEFF/bounties\x07FFFFFF to see who has a price on their head, or \x074BDEFF/setbounty (amount)\x07FFFFFF to put one on a player.",
	"Tip | \x07FFFFFFChallenge another player to Betrayal Rock, Paper, Scissors with \x074BDEFF/rps\x07FFFFFF.",
	"Tip | \x07FFFFFFFlip a coin for fun or challenge someone to a coinflip duel with \x074BDEFF/coinflip\x07FFFFFF.",
	"Tip | \x07FFFFFFDeposit cash into the pot with \x074BDEFF/jackpot (amount)\x07FFFFFF. The winner takes it all."
};

static int g_iArcadeTip;

/** The next bounty or casino tip whose command exists here (at most one full turn). */
void TipsArcade_ShowNext()
{
	for (int tries = 0; tries < sizeof(g_sArcadeTips); tries++)
	{
		int index = g_iArcadeTip;
		g_iArcadeTip = (g_iArcadeTip + 1) % sizeof(g_sArcadeTips);
		if (CommandExists(g_sArcadeTipCommands[index]))
		{
			TipsArcade_Print(g_sArcadeTips[index]);
			return;
		}
	}
}

static void TipsArcade_Print(const char[] tip)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Chat_IsHuman(client) && g_Cache[client].tips && TitanArcade_Shown(client))
		{
			PrintToChat(client, "\x01%s%s", C_GREY, tip);
		}
	}
}
