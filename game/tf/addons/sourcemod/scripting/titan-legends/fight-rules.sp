// titan-legends: no player heals a legend, and its bot fights at full skill (#1208).
// - Heals: every heal TF2 gives a player goes through CTFPlayer::TakeHealth
//   (Medic beams, the Crusader's Crossbow, dispensers, the Amputator, the
//   Concheror, health packs, class regen). A detour on it (gamedata
//   tf2.titan.txt) gives a legend nothing, on robot and normal servers, so its
//   health only moves by the fight's own rules (SetEntityHealth in spawn.sp,
//   scale.sp, hit-guard.sp). The first blocked heal of a legend, and one every
//   30 s after it, is logged:
//     titan-legends: legend heal blocked id=... amount=24 health=59000
//   Without the gamedata the plugin still runs and logs that heals are open.
// - Skill: a promoted MvM robot kept its popfile skill (often Easy or Normal),
//   so it missed most shots. Every legend bot is set to Expert (VScript
//   SetDifficulty), which prints to the server console:
//     titan-legends: legend bot difficulty=3 (3 = expert)
//   Two seconds in, its weapons' damage attributes (#1083) are logged:
//     titan-legends: legend strength check id=... damage_bonus=2.00/2.00/2.00
//     damage_penalty=1.00/1.00/1.00

#define FIGHT_RULES_HEAL_LOG_SECONDS 30.0

static DynamicDetour s_hTakeHealth;

/** GetGameTime() of the last heal-blocked line of each client, 0.0 none. */
static float s_fHealLoggedAt[MAXPLAYERS + 1];

void FightRules_Init()
{
	GameData conf = new GameData("tf2.titan");
	if (conf != null)
	{
		s_hTakeHealth = DynamicDetour.FromConf(conf, "CTFPlayer::TakeHealth");
		delete conf;
	}
	if (s_hTakeHealth == null || !s_hTakeHealth.Enable(Hook_Pre, FightRules_OnTakeHealth))
	{
		delete s_hTakeHealth;
		LogError("titan-legends: no CTFPlayer::TakeHealth detour (gamedata tf2.titan.txt): players can heal legends (#1208)");
		return;
	}
	LogMessage("titan-legends: legend heal block on (CTFPlayer::TakeHealth, #1208)");
}

public MRESReturn FightRules_OnTakeHealth(int client, DHookReturn ret, DHookParam params)
{
	if (client < 1 || client > MaxClients)
	{
		return MRES_Ignored;
	}
	int slot = Legends_SlotOf(client);
	if (slot == -1)
	{
		return MRES_Ignored;
	}
	float now = GetGameTime();
	if (s_fHealLoggedAt[client] == 0.0 || now < s_fHealLoggedAt[client]
		|| now - s_fHealLoggedAt[client] >= FIGHT_RULES_HEAL_LOG_SECONDS)
	{
		s_fHealLoggedAt[client] = now;
		LogToGame("titan-legends: legend heal blocked id=%s amount=%.0f health=%d",
			g_Boss[slot].id, view_as<float>(params.Get(1)), GetClientHealth(client));
	}
	ret.Value = 0;
	return MRES_Supercede;
}

/** The legend of `slot` is out on `client` (spawn.sp Spawn_Promote): its bot at Expert, its strength logged. */
void FightRules_Promoted(int client, int slot)
{
	s_fHealLoggedAt[client] = 0.0;
	if (IsFakeClient(client))
	{
		SetVariantString("if (self.IsBotOfType(1337)) { self.SetDifficulty(3); printl(\"titan-legends: legend bot difficulty=\" + self.GetDifficulty() + \" (3 = expert)\"); }");
		AcceptEntityInput(client, "RunScriptCode");
	}
	DataPack pack;
	CreateDataTimer(2.0, FightRules_StrengthCheck, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteCell(GetClientUserId(client));
	pack.WriteCell(slot);
}

public Action FightRules_StrengthCheck(Handle timer, DataPack pack)
{
	pack.Reset();
	int userid = pack.ReadCell();
	int slot = pack.ReadCell();
	int client = GetClientOfUserId(userid);
	if (client == 0 || Legends_SlotOfUserId(userid) != slot || !IsPlayerAlive(client) || !g_bAttrib)
	{
		return Plugin_Stop;
	}
	char bonus[32], penalty[32];
	for (int i = 0; i < 3; i++)
	{
		int weapon = GetPlayerWeaponSlot(client, i);
		Format(bonus, sizeof(bonus), "%s%s%.2f", bonus, i > 0 ? "/" : "", FightRules_Attribute(weapon, 2));
		Format(penalty, sizeof(penalty), "%s%s%.2f", penalty, i > 0 ? "/" : "", FightRules_Attribute(weapon, 1));
	}
	LogToGame("titan-legends: legend strength check id=%s damage_bonus=%s damage_penalty=%s",
		g_Boss[slot].id, bonus, penalty);
	return Plugin_Stop;
}

/** Value of the attribute `index` on `weapon`, 1.0 when it has none (or there is no weapon). */
static float FightRules_Attribute(int weapon, int index)
{
	if (weapon == -1)
	{
		return 1.0;
	}
	Address attribute = TF2Attrib_GetByDefIndex(weapon, index);
	return attribute != Address_Null ? TF2Attrib_GetValue(attribute) : 1.0;
}
