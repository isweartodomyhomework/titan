// titan-legends: pure logic of the legend kill feed (#864), no game calls,
// tested by tests/test-titan-legends-killfeed.sp. One row per legend, keyed by
// the roster power like the signature skills (signature.sp; the roster is
// data, nothing here names a player): the text its kills show in the kill
// feed (its signature skill, #867) and the stock TF2 kill icon (the game's own
// d_<icon> HUD texture, nothing to download).

/** Icon of a kill ON a legend (the stock skull TF2 falls back to). */
#define KILLFEED_DEATH_ICON    "skull_tf"
/** TF_DEATHFLAG_MINIBOSS: the victim is a giant. */
#define KILLFEED_FLAG_MINIBOSS 0x200
/** crit_type of a full crit: the icon in its red crit frame. */
#define KILLFEED_CRIT_FULL     2
/** Room for a kill feed text or icon name. */
#define KILLFEED_TEXT_BYTES    32

// Jun (I), Poot Man (II), Lecubon (III), Eightsheer (IV), Leeroy (V), dude (VI), fk456 (VII).
static const char s_sKillFeedKeys[][] =
{
	"kritzkrieg", "brawl", "larper", "mimic", "arrowVolley", "revengeCrits", "cloak"
};
static const char s_sKillFeedTexts[][] =
{
	"Nuclear Option", "Wall of Text", "The Larper", "Purple Inferno", "Hunter's Mark", "Thread Lock", "Backstab Tour"
};
static const char s_sKillFeedIcons[][] =
{
	"spellbook_meteor", "merasmus_zap", "headtaker", "spellbook_fireball", "eyeball_rocket", "spellbook_lightning",
	"spellbook_teleport"
};

/** Row of a roster power key (the old key `barrage` is `larper`), -1 when unknown. */
int KillFeed_Row(const char[] power)
{
	if (StrEqual(power, "barrage"))
	{
		return 2;
	}
	for (int i = 0; i < sizeof(s_sKillFeedKeys); i++)
	{
		if (StrEqual(power, s_sKillFeedKeys[i]))
		{
			return i;
		}
	}
	return -1;
}

/** Kill feed text of a legend's kills; "" for an unknown power. */
void KillFeed_Text(const char[] power, char[] out, int maxlen)
{
	int row = KillFeed_Row(power);
	if (row == -1)
	{
		strcopy(out, maxlen, "");
		return;
	}
	strcopy(out, maxlen, s_sKillFeedTexts[row]);
}

/** Stock kill icon of a legend's kills; the skull for an unknown power. */
void KillFeed_Icon(const char[] power, char[] out, int maxlen)
{
	int row = KillFeed_Row(power);
	if (row == -1)
	{
		strcopy(out, maxlen, KILLFEED_DEATH_ICON);
		return;
	}
	strcopy(out, maxlen, s_sKillFeedIcons[row]);
}

/** Death flags of a kill on a legend: the giant mark on top of the game's own. */
int KillFeed_VictimFlags(int flags)
{
	return flags | KILLFEED_FLAG_MINIBOSS;
}

/** " and 2 more" after the first name of a chat line, "" for a single kill. */
void KillFeed_More(int kills, char[] out, int maxlen)
{
	if (kills <= 1)
	{
		strcopy(out, maxlen, "");
		return;
	}
	FormatEx(out, maxlen, " and %d more", kills - 1);
}
