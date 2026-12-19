// titan-players: the credit of the stat-multiplier mods (TF2x10, TF2x1000)
// shown once, under !help > "About x10" / "About x1000". The mods used to
// repeat it in chat every 5.5 minutes together with an ad for another
// community's Steam group (/x10group, /x1000group); both are gone (#923).
// No game calls here, so tests/test-titan-players.sp can include it.

#define HELP_MOD_LEN 8
#define HELP_CREDIT_LEN 256

/** Each mod's `<mode>` tag and the cvar its plugin creates (tf2x10.sp, tf2x1000.sp). */
static const char g_sHelpModModes[][] = { "x1000", "x10" };
static const char g_sHelpModCvars[][] = { "tf2x1000_enabled", "tf2x10_enabled" };

/** Number of stat-multiplier mods with a credit. */
int Help_ModCount()
{
	return sizeof(g_sHelpModModes);
}

/** Mode tag and enable cvar of mod `index` (0 .. Help_ModCount() - 1). */
void Help_ModAt(int index, char[] mode, int modeLen, char[] cvar, int cvarLen)
{
	strcopy(mode, modeLen, g_sHelpModModes[index]);
	strcopy(cvar, cvarLen, g_sHelpModCvars[index]);
}

/**
 * The credit line of mod `mode` ("x10" or "x1000"), from the authors named
 * in the plugins' headers. False (and an empty line) for any other mode.
 */
bool Help_ModCredit(const char[] mode, char[] line, int maxlen)
{
	line[0] = '\0';
	if (!StrEqual(mode, "x10") && !StrEqual(mode, "x1000"))
	{
		return false;
	}
	Format(line, maxlen, "%s is the TF2%s mod: configs by UltiMario and Mr. Blue, plugin by Wliu, based on Isatis's and InvisGhost's code.", mode, mode);
	return true;
}
