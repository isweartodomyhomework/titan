// titan-consumables: the MvM Cash Pack (titantf/titan#1074). MvM credits at
// once, a share of the wave's cash: titan_cashpack_share of the credits the
// previous wave dropped (tf_mann_vs_machine_stats m_previousWaveStats, the
// game's own count, so it follows any money scaling), clamped by
// titan_cashpack_min and titan_cashpack_max. Wave 1 has no previous wave, so it
// gives the minimum.
//
// Only on MvM servers, during a mission (setup or a running wave), on RED. One
// per player per wave, keyed by SteamID so a reconnect keeps it; a lost wave
// starts a fresh attempt. The consume waits for the server (results.sp): the
// credits are given only on `applied`, and refunded as undelivered otherwise.

#define CASHPACK_SOUND "MVM.MoneyPickup"
#define CASHPACK_STATS_CLASS "CTFMannVsMachineStats"

static StringMap s_UsedWave; // SteamID64 → the wave of the player's last Cash Pack

void CashPack_Init()
{
	s_UsedWave = new StringMap();
	HookEvent("mvm_begin_wave", CashPack_OnBeginWave, EventHookMode_PostNoCopy);
	HookEvent("mvm_wave_failed", CashPack_OnWaveFailed, EventHookMode_PostNoCopy);
	HookEventEx("mvm_reset_stats", CashPack_OnResetStats, EventHookMode_PostNoCopy);
}

/** Runs on every map start (Globals_OnMapStart): a new map is a new mission. */
void CashPack_Precache()
{
	s_UsedWave.Clear();
	PrecacheScriptSound(CASHPACK_SOUND);
}

static bool CashPack_SteamId(int client, char[] out, int maxlen)
{
	return GetClientAuthId(client, AuthId_SteamID64, out, maxlen);
}

static bool CashPack_UsedThisWave(int client)
{
	char auth[24];
	int wave = 0;
	return CashPack_SteamId(client, auth, sizeof(auth)) && s_UsedWave.GetValue(auth, wave)
		&& wave == Gamemode_MvMWave();
}

/** mvm_begin_wave: the next wave opens a new use for everyone; older marks go. */
public void CashPack_OnBeginWave(Event event, const char[] name, bool dontBroadcast)
{
	CashPack_ForgetWave(false);
}

/** mvm_wave_failed: the wave is played again, as a fresh attempt. */
public void CashPack_OnWaveFailed(Event event, const char[] name, bool dontBroadcast)
{
	CashPack_ForgetWave(true);
}

/** mvm_reset_stats: the mission restarted or changed. */
public void CashPack_OnResetStats(Event event, const char[] name, bool dontBroadcast)
{
	s_UsedWave.Clear();
}

/** Drop the marks of the current wave (`current`) or of every other wave. */
static void CashPack_ForgetWave(bool current)
{
	int wave = Gamemode_MvMWave();
	StringMapSnapshot keys = s_UsedWave.Snapshot();
	char auth[24];
	int used;
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, auth, sizeof(auth));
		if (s_UsedWave.GetValue(auth, used) && (used == wave) == current)
		{
			s_UsedWave.Remove(auth);
		}
	}
	delete keys;
}

/** Refusals before the consume: the pack is not spent. */
bool CashPack_CheckUsable(int client)
{
	if (!Gamemode_PlayingMvM())
	{
		Titan_PrintPlain(client, "\x07FF4040The MvM Cash Pack works only on MvM servers. The item was not consumed.");
		return false;
	}
	if (!Gamemode_MvMMissionOpen())
	{
		Titan_PrintPlain(client, "\x07FF4040Use the MvM Cash Pack during a mission, in setup or while a wave runs. The item was not consumed.");
		return false;
	}
	if (GetClientTeam(client) != view_as<int>(TFTeam_Red))
	{
		Titan_PrintPlain(client, "\x07FF4040Join RED to use the MvM Cash Pack. The item was not consumed.");
		return false;
	}
	if (CashPack_UsedThisWave(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You already used an MvM Cash Pack this wave. The next one works from the next wave. The item was not consumed.");
		return false;
	}
	return true;
}

/** One credit count of a wave stats table of tf_mann_vs_machine_stats (0 = not readable). */
static int CashPack_StatsCredits(const char[] table)
{
	int stats = FindEntityByClassname(-1, "tf_mann_vs_machine_stats");
	if (stats == -1)
	{
		return 0;
	}
	// Every wave table has the same members: the member's offset inside its
	// table, added to the table's own offset, reads it from that table.
	PropFieldType type;
	int bits, member = -1;
	int base = FindSendPropInfo(CASHPACK_STATS_CLASS, table);
	if (base <= 0 || FindSendPropInfo(CASHPACK_STATS_CLASS, "nCreditsDropped", type, bits, member) <= 0 || member < 0)
	{
		return 0;
	}
	int credits = GetEntData(stats, base + member);
	return credits > 0 ? credits : 0;
}

/** The credits a Cash Pack gives now, and the wave cash it is a share of. */
static int CashPack_Amount(int &waveCash)
{
	waveCash = CashPack_StatsCredits("m_previousWaveStats");
	int amount = RoundToFloor(float(waveCash) * g_cvCashPackShare.FloatValue);
	int least = g_cvCashPackMin.IntValue;
	int most = g_cvCashPackMax.IntValue;
	if (amount < least)
	{
		amount = least;
	}
	if (most > 0 && amount > most)
	{
		amount = most;
	}
	return amount;
}

/** Applied consume: the credits, the sound and the call-out. False = refund. */
bool CashPack_Apply(int client)
{
	if (!Gamemode_MvMMissionOpen() || GetClientTeam(client) != view_as<int>(TFTeam_Red) || CashPack_UsedThisWave(client))
	{
		return false; // the mission ended, the player left RED, or a second use slipped in
	}
	char auth[24];
	if (!CashPack_SteamId(client, auth, sizeof(auth)))
	{
		return false;
	}
	int waveCash;
	int amount = CashPack_Amount(waveCash);
	int before = GetEntProp(client, Prop_Send, "m_nCurrency");
	SetEntProp(client, Prop_Send, "m_nCurrency", before + amount);
	int wave = Gamemode_MvMWave();
	s_UsedWave.SetValue(auth, wave);
	EmitGameSoundToClient(client, CASHPACK_SOUND);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s opened an \x0700B140MvM Cash Pack\x01: +$%d credits!", name, amount);
	char what[128];
	Format(what, sizeof(what), "applied credits=%d before=%d after=%d wave=%d wave_cash=%d", amount, before, before + amount, wave, waveCash);
	Cons_Log(client, CASHPACK_FUNCTION, what);
	LogMessage("MvM Cash Pack: %L got %d credits in wave %d (previous wave dropped %d), %d -> %d", client, amount, wave, waveCash, before, before + amount);
	return true;
}
