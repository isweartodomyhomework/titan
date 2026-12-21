// titan-economy: pure logic with no game or API state: counter keys, milli-XP,
// boost labels, supercharge tiers and the display formatting.
// Included by titan-economy.sp before globals.sp, and by
// tests/test-titan-economy.sp, which runs these functions inside SourceMod
// (`bun run game:test:sm`). Needs <sourcemod> and <titan/common/number> first.

#define ECON_RARITY_MYTHIC "FFD700"

/* -------------------------------- counters --------------------------------- */

/** Base XP to milli-XP (fractional legacy awards such as 0.325 XP survive). */
int Awards_Milli(float baseXp)
{
	return RoundToCeil(baseXp * 1000.0);
}

/**
 * The hot counter of an XP award: `xp:<reason>`, or `xp:<reason>:afkVictim`
 * for a kill or assist on an AFK human (the server grants 0). An AFK earner
 * earns in full (#799), so there is no earner modifier.
 */
void Economy_XpCounterKey(const char[] reason, char[] key, int maxlen, bool afkVictim = false)
{
	Format(key, maxlen, "xp:%s%s", reason, afkVictim ? ":afkVictim" : "");
}

/** The career stat counter `stat:<key>`. */
void Economy_StatCounterKey(const char[] stat, char[] key, int maxlen)
{
	Format(key, maxlen, "stat:%s", stat);
}

/** The career amount counter `amount:<key>` (damage, healing: the delta is the whole amount). */
void Economy_AmountCounterKey(const char[] stat, char[] key, int maxlen)
{
	Format(key, maxlen, "amount:%s", stat);
}

/**
 * Display estimate of the rebirth boost on top of an award of `milli`: the
 * server multiplies career XP by `pct` / 100 after every other boost. Returns
 * only the extra part (0 without a rebirth).
 */
int Economy_RebirthEstimate(int milli, int pct)
{
	if (milli <= 0 || pct <= 100)
	{
		return 0;
	}
	// Float math: big native awards (faucets) times the percent would overflow 32 bits.
	return RoundToFloor(float(milli) * float(pct - 100) / 100.0);
}

/* --------------------------------- boosts ---------------------------------- */

/** "2X" / "+50％" / "1.25X" label of a bonus ×100. */
void Boosts_Label(int pct, char[] out, int maxlen)
{
	if (pct < 100)
	{
		Format(out, maxlen, "+%d％", pct);
	}
	else if (pct % 100 == 0)
	{
		Format(out, maxlen, "%dX", pct / 100);
	}
	else if (pct % 10 == 0)
	{
		Format(out, maxlen, "%.1fX", float(pct) / 100.0);
	}
	else
	{
		Format(out, maxlen, "%.2fX", float(pct) / 100.0);
	}
}

/** Highest supercharge tier reached after `seconds` on the server (-1 = none). */
int Boosts_TierFor(float seconds, const int[] tierSeconds, int count)
{
	for (int i = count - 1; i >= 0; i--)
	{
		if (seconds >= float(tierSeconds[i]))
		{
			return i;
		}
	}
	return -1;
}

/* --------------------------------- display --------------------------------- */

/**
 * Rarity colours, every quality (ITEM_QUALITIES / QUALITY_RGB of
 * @hype/contracts/items, pinned by apps/server/src/quality-lists.test.ts).
 * Case sensitive; anything else is Common grey.
 */
void Display_RarityColor(const char[] rarity, char[] out, int maxlen)
{
	static const char names[][] = { "Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic", "Holy", "Divine", "Grand", "Sacred", "Exotic", "Corrupted", "Lost", "Titanium" };
	static const char colors[][] = { "7E7E7E", "00AA4C", "008EC1", "AC00E6", "DB9E1C", "FFD700", "1AA691", "6C70E8", "E66E32", "C887EC", "921B54", "7A1515", "0BB2D4", "EB4B4B" };
	for (int i = 0; i < sizeof(names); i++)
	{
		if (StrEqual(rarity, names[i]))
		{
			strcopy(out, maxlen, colors[i]);
			return;
		}
	}
	strcopy(out, maxlen, "7E7E7E");
}

/** Milli-XP for display: "0.325" below 1 XP, otherwise grouped "1,234". */
void Display_Xp(int milli, char[] out, int maxlen)
{
	if (milli > 0 && milli < 1000)
	{
		// Integer digits: float(325) / 1000.0 printed "0.324" (32-bit float), so no float here.
		Format(out, maxlen, "0.%03d", milli);
		return;
	}
	Titan_FormatNumber(milli / 1000, out, maxlen);
}

/** Legacy FormatProgression: "[cur/span]" inside the current level. */
void Display_Progression(int score, char[] out, int maxlen)
{
	int span;
	int current;
	if (score <= 25000)
	{
		span = 1000;
		current = score - (score / span) * span;
	}
	else
	{
		span = 20000;
		current = score - 25000 - ((score - 25000) / span) * span;
	}
	char cur[24], max[24];
	Titan_FormatNumber(current, cur, sizeof(cur));
	Titan_FormatNumber(span, max, sizeof(max));
	Format(out, maxlen, "[%s/%s]", cur, max);
}
