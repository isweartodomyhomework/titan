/**
 * Plays one Machine Attacks story map to its own end on a throwaway offline server (titantf/titan#643, #708).
 * Nine helpers stand in for players: they cannot die, kill what they meet and try every trigger, button and
 * breakable. run.py starts one server per map; the line "FULL643 RESULT <map> ENDED" means that the map
 * asked for the next map or that its wave was won.
 */
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#define PUP 9
int g_iBot[PUP], g_iT, g_iPhase, g_iWaveAt, g_iTour, g_iBtn, g_iStay, g_iWalk, g_iSpawned, g_iKilled, g_iNew, g_iDone, g_iFails;
char g_sTarget[96], g_sMap[96];
float g_fWave, g_fFirst; // game time of the wave start and of the first robot (#715 pacing)
bool g_bDoor; bool g_bTrack[MAXPLAYERS + 1]; float g_vS[MAXPLAYERS + 1][3], g_vW[MAXPLAYERS + 1][3], g_fPath[MAXPLAYERS + 1], g_fNet[MAXPLAYERS + 1], g_fBorn[MAXPLAYERS + 1], g_fBest;
StringMap g_Seen;
void L(const char[] f, any ...) { char b[1024]; VFormat(b, sizeof(b), f, 2); PrintToServer("FULL643 %s", b); }
public void OnPluginStart()
{
	GetCommandLineParam("-tmmission", g_sTarget, sizeof(g_sTarget));
	char ev[][] = { "mvm_begin_wave", "mvm_wave_complete", "mvm_wave_failed", "teamplay_round_win", "mvm_mission_complete", "mvm_tank_destroyed_by_players" };
	for (int i = 0; i < sizeof(ev); i++) HookEventEx(ev[i], Ev, EventHookMode_Post);
	HookEvent("player_spawn", Sp); AddCommandListener(Chg, "changelevel");
	HookEntityOutput("logic_relay", "OnTrigger", Out); HookEntityOutput("math_counter", "OnHitMax", Out); HookEntityOutput("func_breakable", "OnBreak", Out);
	HookEntityOutput("trigger_multiple", "OnStartTouch", Out); HookEntityOutput("trigger_multiple", "OnStartTouchAll", Out); HookEntityOutput("func_button", "OnPressed", Out); HookEntityOutput("trigger_capture_area", "OnCapTeam1", Out);
}
Action Chg(int c, const char[] cmd, int n)
{
	if (c != 0 || g_iPhase != 1) return Plugin_Continue;
	char m[96]; GetCmdArg(1, m, sizeof(m)); if (StrEqual(m, g_sTarget)) return Plugin_Continue;
	L("ENDED %s by the map: changelevel %s t=%d", g_sMap, m, g_iT); g_iDone |= 2; return Plugin_Stop;
}
void Out(const char[] o, int e, int a, float d)
{
	if (g_iPhase != 1 || !g_iWaveAt || (e >= 0 && e <= MaxClients)) return; // relays and counters have no edict: their index is negative
	char n[96], k[160], c[32]; GetEntPropString(e, Prop_Data, "m_iName", n, sizeof(n)); GetEntityClassname(e, c, sizeof(c)); Format(k, sizeof(k), "%s:%s#%d.%s", c, n, GetEntProp(e, Prop_Data, "m_iHammerID"), o);
	int x; if (g_Seen.GetValue(k, x)) return; g_Seen.SetValue(k, 1); g_iNew = g_iT; L("STORY t=%d %s", g_iT, k);
}
void Ev(Event e, const char[] n, bool d)
{
	if (g_iPhase != 1) return; if (StrEqual(n, "mvm_begin_wave") && !g_iWaveAt) { g_iWaveAt = g_iT; g_fWave = GetGameTime(); }
	L("EVENT t=%d %s team=%d wave=%d/%d", g_iT, n, StrEqual(n, "teamplay_round_win") ? e.GetInt("team") : 0, Wave(), Waves());
	if (StrEqual(n, "mvm_wave_complete")) { g_iDone |= 1; g_iNew = g_iT; } if (StrEqual(n, "mvm_mission_complete")) g_iDone |= 4; if (StrEqual(n, "mvm_wave_failed") && g_iWaveAt) g_iFails++;
}
bool Pup(int c) { for (int i = 0; i < PUP; i++) if (g_iBot[i] == c) return true; return false; }
void Sp(Event e, const char[] n, bool d) { int c = GetClientOfUserId(e.GetInt("userid")); if (c && !Pup(c) && GetClientTeam(c) == 3) { if (g_fWave > 0.0 && g_fFirst == 0.0) g_fFirst = GetGameTime(); g_iSpawned++; g_bTrack[c] = false; } }
int Res() { return FindEntityByClassname(-1, "tf_objective_resource"); }
int Wave() { int e = Res(); return e == -1 ? -1 : GetEntProp(e, Prop_Send, "m_nMannVsMachineWaveCount"); }
int Waves() { int e = Res(); return e == -1 ? -1 : GetEntProp(e, Prop_Send, "m_nMannVsMachineMaxWaveCount"); }
public void OnMapStart()
{
	GetCurrentMap(g_sMap, sizeof(g_sMap)); g_iT = g_iWaveAt = g_iTour = g_iBtn = g_iStay = g_iWalk = g_iSpawned = g_iKilled = g_iNew = g_iDone = g_iFails = 0; g_fBest = g_fWave = g_fFirst = 0.0; for (int i = 0; i < PUP; i++) g_iBot[i] = -1; for (int i = 1; i <= MaxClients; i++) g_bTrack[i] = false;
	delete g_Seen; g_Seen = new StringMap(); g_iPhase = g_sTarget[0] && StrEqual(g_sMap, g_sTarget) ? 1 : 0; L("START %s", g_sMap);
	CreateTimer(1.0, Tick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE); CreateTimer(0.2, Walk, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	ServerCommand("sm plugins unload titan-lock"); ServerCommand("sv_hibernate_when_empty 0; tf_allow_server_hibernation 0; mp_timelimit 0");
}
void Speed(float f) { FindConVar("sv_cheats").SetInt(1); ConVar c = FindConVar("host_timescale"); c.SetFloat(f); }
public Action Walk(Handle t)
{
	if (g_iPhase != 1) return Plugin_Continue; float v[3];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || Pup(i) || GetClientTeam(i) != 3 || !IsPlayerAlive(i)) { g_bTrack[i] = false; continue; }
		GetClientAbsOrigin(i, v); v[2] = 0.0; if (!g_bTrack[i]) { g_bTrack[i] = true; g_fPath[i] = g_fNet[i] = 0.0; g_vW[i] = v; g_vS[i] = v; g_fBorn[i] = GetGameTime(); continue; }
		float d = GetVectorDistance(v, g_vW[i]); g_vW[i] = v; if (d > 150.0) { g_vS[i] = v; continue; } if (d < 2.0) continue;
		bool was = g_fPath[i] >= 300.0; g_fPath[i] += d; if (!was && g_fPath[i] >= 300.0) g_iWalk++; float n = GetVectorDistance(v, g_vS[i]); if (n > g_fBest) g_fBest = n;
	}
	return Plugin_Continue;
}
Action Dmg(int v, int &a, int &inf, float &dmg, int &t) { dmg = 0.0; return Plugin_Handled; }
void Put(int c, float v[3]) { if (c < 1 || !IsClientInGame(c)) return; if (!IsPlayerAlive(c)) TF2_RespawnPlayer(c); if (IsPlayerAlive(c)) TeleportEntity(c, v, NULL_VECTOR, view_as<float>({0.0, 0.0, 0.0})); }
void Center(int e, float o[3]) { float lo[3], hi[3]; GetEntPropVector(e, Prop_Data, "m_vecAbsOrigin", o); GetEntPropVector(e, Prop_Send, "m_vecMins", lo); GetEntPropVector(e, Prop_Send, "m_vecMaxs", hi); o[0] += (lo[0] + hi[0]) / 2.0; o[1] += (lo[1] + hi[1]) / 2.0; o[2] += lo[2] + 4.0; }
bool Late(char[] n)
{
	// ep4: missions 3 to 5 only after mission 2 is won, as in a real game
	int q; if (StrContains(g_sMap, "mvm_ma_ep4_") == 0 && (StrContains(n, "trig_mission") == 0 || StrContains(n, "trig_control") == 0) && !g_Seen.GetValue("math_counter:count_rb2_4#47208.OnHitMax", q)) return true;
	// the trigger at the story's end comes last: after 300 s, when nothing new happened for 120 s
	char x[][] = { "trig_finish", "trig_count_finish", "trig_final", "trig_complat", "trig_continue", "trig_con2" }; if (g_iT > 300 && g_iT > g_iNew + 120) return false;
	for (int i = 0; i < sizeof(x); i++) if (StrContains(n, x[i]) == 0) return true; return false;
}
void Rand(int e, float o[3], float p[3]) { float lo[3], hi[3]; GetEntPropVector(e, Prop_Send, "m_vecMins", lo); GetEntPropVector(e, Prop_Send, "m_vecMaxs", hi); for (int i = 0; i < 2; i++) p[i] = o[i] + (hi[i] - lo[i]) * GetRandomFloat(-0.45, 0.45); p[2] = o[2] + (hi[2] - lo[2]) * GetRandomFloat(0.0, 0.8); }
bool Skip(int e) { char n[96]; GetEntPropString(e, Prop_Data, "m_iName", n, sizeof(n)); if (Late(n)) return true; return StrContains(n, "secret", false) != -1 || StrContains(n, "lost", false) != -1 || StrContains(n, "restart", false) != -1; }
bool SkipH(int e) { static int h[] = { 4374588, 1314413, 1657240 }; int x = GetEntProp(e, Prop_Data, "m_iHammerID"); for (int i = 0; i < sizeof(h); i++) if (h[i] == x) return true; return false; }
int Hold()
{
	// ep4, ep13: four bosses have to die inside this trigger, so the helpers wait in it and robots outside live on
	int e = -1, q; char n[64]; bool a = StrContains(g_sMap, "mvm_ma_ep4_") == 0, b = StrContains(g_sMap, "mvm_ma_ep13_") == 0; if (StrContains(g_sMap, "mvm_ma_ep15_") == 0) { while ((e = FindEntityByClassname(e, "trigger_multiple")) != -1) { GetEntPropString(e, Prop_Data, "m_iName", n, 64); if (StrEqual(n, "mis6_trig_area_defend") && !GetEntProp(e, Prop_Data, "m_bDisabled")) return e; } return -1; }
	if (!a && !b) return -1;
	if (g_Seen.GetValue(a ? "math_counter:count_rb4_4#83142.OnHitMax" : "math_counter:count4#85450.OnHitMax", q)) return -1;
	while ((e = FindEntityByClassname(e, "trigger_multiple")) != -1) { GetEntPropString(e, Prop_Data, "m_iName", n, 64); if (StrEqual(n, a ? "trig_kill_bot3" : "trig_kill_boss") && !GetEntProp(e, Prop_Data, "m_bDisabled")) return e; }
	return -1;
}
bool Spare(int c)
{
	int q; bool a = StrContains(g_sMap, "mvm_ma_ep4_") == 0, b = StrContains(g_sMap, "mvm_ma_ep13_") == 0; if (!a && !b) return false;
	if (!g_Seen.GetValue(a ? "logic_relay:rl_mission4#82688.OnTrigger" : "logic_relay:boss_rl#77460.OnTrigger", q) || g_Seen.GetValue(a ? "math_counter:count_rb4_4#83142.OnHitMax" : "math_counter:count4#85450.OnHitMax", q) || GetGameTime() - g_fBorn[c] > 400.0) return false;
	int e = Hold(); if (e == -1) return true; float o[3], lo[3], hi[3], v[3]; GetClientAbsOrigin(c, v);
	GetEntPropVector(e, Prop_Data, "m_vecAbsOrigin", o); GetEntPropVector(e, Prop_Send, "m_vecMins", lo); GetEntPropVector(e, Prop_Send, "m_vecMaxs", hi);
	for (int i = 0; i < 3; i++) if (v[i] < o[i] + lo[i] || v[i] > o[i] + hi[i]) return true; return false;
}
void Tour()
{
	int h = Hold(); if (h != -1) { float u[3], w[3]; Center(h, u); for (int i = 0; i < PUP; i++) { Rand(h, u, w); w[2] = u[2] + 20.0; Put(g_iBot[i], w); } g_iStay = 12; return; }
	ArrayList a = new ArrayList(); int e = -1; char c[32]; float o[3]; char n[64]; bool door;
	while ((e = FindEntityByClassname(e, "trigger_multiple")) != -1) { GetEntPropString(e, Prop_Data, "m_iName", n, 64); if (StrEqual(n, "trig_secret_door") && !GetEntProp(e, Prop_Data, "m_bDisabled")) { Center(e, o); door = true; if (!g_bDoor) Put(g_iBot[0], o); } } // ep1: somebody has to stay at this door
	g_bDoor = door;
	while ((e = FindEntityByClassname(e, "trigger_*")) != -1) { GetEntityClassname(e, c, 32); if ((StrEqual(c, "trigger_multiple") || StrEqual(c, "trigger_once") || StrEqual(c, "trigger_capture_area") || StrEqual(c, "trigger_teleport")) && !GetEntProp(e, Prop_Data, "m_bDisabled") && !Skip(e) && !SkipH(e)) a.Push(e); }
	if (a.Length)
	{
		// one round all together for 2 s each, then one round spread out for 8 s each
		int round = g_iTour / a.Length;
		if (round % 2 == 0) { e = a.Get(g_iTour++ % a.Length); Center(e, o); float q[3]; for (int i = g_bDoor ? 1 : 0; i < PUP; i++) { q = o; if (i > 1) Rand(e, o, q); Put(g_iBot[i], q); } g_iStay = 2; }
		else { for (int i = g_bDoor ? 1 : 0; i < PUP; i++) { e = a.Get(g_iTour++ % a.Length); Center(e, o); Put(g_iBot[i], o); } g_iStay = 8; }
	}
	delete a;
}
int Any() { for (int i = 0; i < PUP; i++) if (g_iBot[i] > 0 && IsClientInGame(g_iBot[i]) && IsPlayerAlive(g_iBot[i])) return g_iBot[i]; return 0; }
void Fight()
{
	int p = Any(), e = -1; if (!p) return;
	for (int i = 1; i <= MaxClients; i++) if (g_bTrack[i] && IsClientInGame(i) && IsPlayerAlive(i) && GetGameTime() - g_fBorn[i] > 12.0 && !Spare(i)) { TF2_RemoveCondition(i, TFCond_Ubercharged); TF2_RemoveCondition(i, TFCond_UberchargedHidden); SDKHooks_TakeDamage(i, p, p, 60000.0, DMG_BULLET); if (IsPlayerAlive(i) && GetGameTime() - g_fBorn[i] > 25.0) ForcePlayerSuicide(i); g_iKilled++; }
	char cl[][] = { "tank_boss", "base_boss", "func_breakable", "func_physbox", "headless_hatman", "eyeball_boss", "merasmus", "tf_zombie", "obj_sentrygun", "prop_dynamic", "prop_physics" };
	for (int k = 0; k < sizeof(cl); k++) { e = -1; while ((e = FindEntityByClassname(e, cl[k])) != -1) if (GetEntProp(e, Prop_Data, "m_takedamage") == 2 && !Skip(e) && !(k == 8 && GetEntProp(e, Prop_Send, "m_iTeamNum") != 3)) SDKHooks_TakeDamage(e, p, p, k < 2 ? 6000.0 : 20000.0, DMG_BULLET); }
	ArrayList b = new ArrayList(); e = -1; while ((e = FindEntityByClassname(e, "func_button")) != -1) if (!GetEntProp(e, Prop_Data, "m_bLocked") && !Skip(e)) b.Push(e);
	if (b.Length) { e = b.Get(g_iBtn++ % b.Length); SDKHooks_TakeDamage(e, p, p, 100.0, DMG_BULLET); AcceptEntityInput(e, "Press", p, p); }
	delete b;
}
void Finish(const char[] r)
{
	L("WALKED %s robots=%d farthest=%.0f", g_sMap, g_iWalk, g_fBest);
	// game seconds from the wave start to the first robot and to the end (the story's pace, #715)
	if (g_fWave > 0.0) L("PACE %s first_robot=%.1f total=%.1f", g_sMap, g_fFirst > 0.0 ? g_fFirst - g_fWave : -1.0, GetGameTime() - g_fWave);
	L("RESULT %s %s mission=- waveat=%d walked=%d spawned=%d killed=%d done=%d fails=%d wave=%d/%d ents=%d t=%d lastnew=%d", g_sMap, r, g_iWaveAt, g_iWalk, g_iSpawned, g_iKilled, g_iDone, g_iFails, Wave(), Waves(), GetEntityCount(), g_iT, g_iNew); L("DONE %s", g_sMap); g_iPhase = 3; Speed(1.0);
}
public Action Tick(Handle t)
{
	g_iT++;
	if (g_iPhase != 1) return Plugin_Continue;
	ConVar idle = FindConVar("mp_idledealmethod"); if (idle != null && idle.IntValue != 0) idle.SetInt(0); // the game kicks helpers that never move (#708)
	int st = view_as<int>(GameRules_GetRoundState()); if (g_iWaveAt) { ConVar s = FindConVar("sv_allow_point_servercommand"); char v[16]; s.GetString(v, 16); if (!StrEqual(v, "always")) s.SetString("always"); }
	if (g_iT == 8) for (int i = 0; i < PUP; i++) { char n[16]; Format(n, 16, "Helper%d", i + 1); g_iBot[i] = CreateFakeClient(n); }
	if (g_iT == 12) { int red; for (int i = 0; i < PUP; i++) if (g_iBot[i] > 0) { ChangeClientTeam(g_iBot[i], 2); TF2_SetPlayerClass(g_iBot[i], view_as<TFClassType>(i + 1)); TF2_RespawnPlayer(g_iBot[i]); SDKHook(g_iBot[i], SDKHook_OnTakeDamage, Dmg); if (GetClientTeam(g_iBot[i]) == 2) red++; } L("HELPERS red=%d state=%d", red, st); }
	if (g_iT == 18) for (int i = 0; i < PUP; i++) if (g_iBot[i] > 0) FakeClientCommand(g_iBot[i], "tournament_player_readystate 1");
	if (g_iT > 18 && st != 4 && st != 5 && g_iT % 15 == 0) { for (int i = 0; i < PUP; i++) if (g_iBot[i] > 0) FakeClientCommand(g_iBot[i], "tournament_player_readystate 1"); GameRules_SetPropFloat("m_flRestartRoundTime", GetGameTime() + 1.0); }
	if (g_iWaveAt && g_iT == g_iWaveAt + 2) { int e = -1, n; while ((e = FindEntityByClassname(e, "game_round_win")) != -1) { AcceptEntityInput(e, "Kill"); n++; } L("LOSS entities removed=%d", n); Speed(5.0); ConVar s = FindConVar("sv_allow_point_servercommand"); s.SetString("always"); }
	if (g_iWaveAt && g_iT > g_iWaveAt + 4 && st == 4) { if (--g_iStay <= 0) Tour(); Fight(); }
	if (g_iWaveAt && g_iT > g_iWaveAt + 4 && g_iT % 25 == 0) { int p = Any(); for (int i = 1; p && i <= MaxClients; i++) if (IsClientInGame(i) && !Pup(i) && GetClientTeam(i) == 3 && IsPlayerAlive(i) && !Spare(i)) { SDKHooks_TakeDamage(i, p, p, 60000.0, DMG_BULLET); if (IsPlayerAlive(i)) ForcePlayerSuicide(i); g_iKilled++; } }
	if (g_iT == 60 && (StrContains(g_sMap, "mvm_ma_ep14_") == 0 || StrContains(g_sMap, "mvm_ma_ep15_") == 0)) { int e = -1; char n[64]; while ((e = FindEntityByClassname(e, "logic_relay")) != -1) { GetEntPropString(e, Prop_Data, "m_iName", n, 64); if (StrEqual(n, "mission6")) { AcceptEntityInput(e, "Trigger"); L("OPENED by the test: %s", n); } } }
	if (g_iT % 30 == 0 && Hold() != -1) { int e = Hold(); float o[3], v[3]; Center(e, o); for (int i = 1; i <= MaxClients; i++) if (IsClientInGame(i) && !Pup(i) && GetClientTeam(i) == 3 && IsPlayerAlive(i)) { GetClientAbsOrigin(i, v); L("BOSS t=%d %N hp=%d at %.0f from the middle, inside=%d", g_iT, i, GetClientHealth(i), GetVectorDistance(v, o), !Spare(i)); } }
	if (g_iT % 120 == 0) L("AT t=%d state=%d wave=%d/%d story=%d lastnew=%d spawned=%d walked=%d ents=%d", g_iT, st, Wave(), Waves(), g_Seen.Size, g_iNew, g_iSpawned, g_iWalk, GetEntityCount());
	bool multi = Waves() > 1;
	if (g_iDone & 2 || g_iDone & 4 || (g_iDone & 1 && !multi && g_iT > g_iNew + 80)) Finish("ENDED");
	else if (g_iT > 4500 || (g_iWaveAt && g_iT - (g_iNew > g_iWaveAt ? g_iNew : g_iWaveAt) > 1500) || (!g_iWaveAt && g_iT > 150)) Finish("STOPPED");
	return Plugin_Continue;
}
