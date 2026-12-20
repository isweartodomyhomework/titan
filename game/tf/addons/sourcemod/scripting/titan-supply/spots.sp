// Spawn points for supply drops, vaults, faucets, chests, item drops and
// oddities, from the shared spot finder (include/titan/spots.inc, #948): a
// random nav mesh spot first, then near a player, then near a health or ammo
// pack, each checked for ground, room, spawn rooms, hurt triggers, objectives,
// players, spacing and team fairness. Positions are picked every 30-40 s and
// used when the event fires; a slot keeps its last point when no spot passes.
// A supply drop picks a fresh spot when it fires instead, away from the last
// few drops (#1042). Staff see fresh picks with sm_spots.

#define SPOTS_SUPPLY 9 // drop, vault, faucet, 3 chests, 3 item drops

static bool s_bSpotsLogged;
static float s_flDropRecent[SUPPLYDROP_RECENT][3];
static int s_iDropRecentCount;
static int s_iDropRecentNext;

void Spots_Register()
{
	RegAdminCmd("sm_spots", Command_Spots, ADMFLAG_GENERIC, "Show where the spot finder would put drops now (20 s); optional count 1-16");
}

void Spots_OnMapStart()
{
	TitanSpots_OnMapStart();
	s_bSpotsLogged = false;
}

/**
 * Log the first search of each map, then a short search at most every 10
 * minutes (a map without a nav mesh comes up short on most searches).
 */
static void Spots_Log(int found, int want, const TitanSpotSource[] sources, const char[] who)
{
	static int lastShort;
	int now = GetTime();
	if (s_bSpotsLogged && (found == want || now - lastShort < 600))
	{
		return;
	}
	if (found < want)
	{
		lastShort = now;
	}
	s_bSpotsLogged = true;
	char line[512];
	TitanSpots_Summary(who, found, want, sources, line, sizeof(line));
	LogMessage("%s", line);
}

public Action Timer_SavePositions(Handle timer)
{
	TitanSpotOptions opt;
	opt.Init();
	opt.count = SPOTS_SUPPLY;
	float spots[TITAN_SPOTS_MAX][3];
	TitanSpotSource sources[TITAN_SPOTS_MAX];
	int found = TitanSpots_Find(spots, sources, opt);
	Spots_Log(found, opt.count, sources, "supply");
	int next = 0;
	Spots_Take(spots, found, next, g_flPosSupplyDrop);
	Spots_Take(spots, found, next, g_flPosVault);
	Spots_Take(spots, found, next, g_flPosFaucet);
	for (int i = 0; i < 3; i++)
	{
		Spots_Take(spots, found, next, g_flPosSupplyChest[i]);
		Spots_Take(spots, found, next, g_flPosItemDrop[i]);
	}

	opt.count = sizeof(g_flPosOddity);
	opt.minSpacing = 384.0;
	found = TitanSpots_Find(spots, sources, opt);
	Spots_Log(found, opt.count, sources, "oddity");
	next = 0;
	for (int i = 0; i < sizeof(g_flPosOddity); i++)
	{
		Spots_Take(spots, found, next, g_flPosOddity[i]);
	}
	return Plugin_Continue;
}

/** A new map or schedule: no last drops to keep away from. */
void Spots_ForgetDrops()
{
	s_iDropRecentCount = 0;
	s_iDropRecentNext = 0;
}

void Spots_RememberDrop(const float spot[3])
{
	s_flDropRecent[s_iDropRecentNext] = spot;
	s_iDropRecentNext = (s_iDropRecentNext + 1) % SUPPLYDROP_RECENT;
	if (s_iDropRecentCount < SUPPLYDROP_RECENT)
	{
		s_iDropRecentCount++;
	}
}

/** Distance from `pos` to the nearest of the last drops, SPOTS_FAR when there were none. */
float Spots_DropApart(const float pos[3])
{
	float nearest = SPOTS_FAR;
	for (int i = 0; i < s_iDropRecentCount; i++)
	{
		float d = GetVectorDistance(pos, s_flDropRecent[i]);
		nearest = d < nearest ? d : nearest;
	}
	return nearest;
}

/**
 * A fresh spot for a supply drop (#1042): new candidates from the spot finder
 * plus the last saved pick, and a random one of them at least SUPPLYDROP_APART
 * from the last few drops. With `anyFar` the one farthest from them will do.
 */
bool Spots_PickDrop(float out[3], bool anyFar)
{
	TitanSpotOptions opt;
	opt.Init();
	opt.count = SUPPLYDROP_CANDIDATES;
	opt.minSpacing = 256.0;
	opt.remember = false;
	float spots[TITAN_SPOTS_MAX + 1][3];
	TitanSpotSource sources[TITAN_SPOTS_MAX + 1];
	int found = TitanSpots_Find(spots, sources, opt);
	if (Util_IsSpot(g_flPosSupplyDrop))
	{
		spots[found++] = g_flPosSupplyDrop;
	}
	if (found == 0)
	{
		return false;
	}
	int start = GetRandomInt(0, found - 1), best = -1;
	float bestApart = -1.0;
	for (int n = 0; n < found; n++)
	{
		int i = (start + n) % found;
		if (!Util_IsSpot(spots[i]))
		{
			continue;
		}
		float apart = Spots_DropApart(spots[i]);
		if (apart >= SUPPLYDROP_APART)
		{
			out = spots[i];
			return true;
		}
		if (apart > bestApart)
		{
			bestApart = apart;
			best = i;
		}
	}
	if (anyFar && best != -1)
	{
		out = spots[best];
		return true;
	}
	return false;
}

static void Spots_Take(const float spots[][3], int found, int &next, float slot[3])
{
	if (next < found)
	{
		slot = spots[next++];
	}
}

public Action Command_Spots(int client, int args)
{
	if (!Titan_IsValidClient(client, false))
	{
		ReplyToCommand(client, "%sIn-game only.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	TitanSpotOptions opt;
	opt.Init();
	opt.count = args > 0 ? GetCmdArgInt(1) : 8;
	opt.remember = false;
	float spots[TITAN_SPOTS_MAX][3];
	TitanSpotSource sources[TITAN_SPOTS_MAX];
	int found = TitanSpots_Find(spots, sources, opt);
	TitanSpots_Show(client, spots, sources, found);
	char line[512], source[16];
	TitanSpots_Summary("sm_spots", found, opt.count, sources, line, sizeof(line));
	LogAction(client, -1, "\"%L\" ran sm_spots: %s", client, line);
	PrintToConsole(client, "%s", line);
	for (int i = 0; i < found; i++)
	{
		TitanSpots_SourceName(sources[i], source, sizeof(source));
		bool outdoor = TitanSpots_IsOutdoor(spots[i]);
		PrintToConsole(client, "#%d %s %.0f %.0f %.0f %s", i + 1, source, spots[i][0], spots[i][1], spots[i][2], outdoor ? "outdoor" : "indoor");
		LogMessage("spot #%d %s %.0f %.0f %.0f %s", i + 1, source, spots[i][0], spots[i][1], spots[i][2], outdoor ? "outdoor" : "indoor");
	}
	Titan_PrintToChat(client, "%d of %d spots shown for 20 s: green nav, yellow near a player, orange near a pack. Details in console.", found, opt.count);
	return Plugin_Handled;
}
