// Tests of the pure rules of titan-mvm's Escort, Raid and Demolition runs (titan-mvm/run-pure.sp,
// #1095): menu ids, the phases (no restart after the end), the held ready-up, the hit cap, the
// Civilian's health and Uber, the capture bar, the marks on the route, the XP cap and the HUD lines,
// and the Civilian run of #1096 (Engineer health, spots, outcome, quarter steps).
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-mvm/run-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-mvm runs",
	author = "Titan",
	description = "SourceMod tests of titan-mvm/run-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-mvm-runs");
	Tests_Run("Run_KindOf", Test_KindOf);
	Tests_Run("Run_Next", Test_Next);
	Tests_Run("Run_Next no restart", Test_NoRestart);
	Tests_Run("Run_HoldsReady", Test_HoldsReady);
	Tests_Run("Run_ShowsWaves", Test_ShowsWaves);
	Tests_Run("Run_CapHit", Test_CapHit);
	Tests_Run("Run_CivilianHealth", Test_CivilianHealth);
	Tests_Run("Run_StartUber", Test_StartUber);
	Tests_Run("Run_SafeStart", Test_SafeStart);
	Tests_Run("Run_CaptureRate", Test_CaptureRate);
	Tests_Run("Run_CaptureStep", Test_CaptureStep);
	Tests_Run("Run_PointCount", Test_PointCount);
	Tests_Run("Run_MarkAt", Test_MarkAt);
	Tests_Run("Run_TargetHealth", Test_TargetHealth);
	Tests_Run("Run_EngineerHealth", Test_EngineerHealth);
	Tests_Run("Run_EngineerSpotFits", Test_EngineerSpotFits);
	Tests_Run("Run_CivilianOutcome", Test_CivilianOutcome);
	Tests_Run("Run_CivilianSteps", Test_CivilianSteps);
	Tests_Run("Run_WinsOnClock", Test_WinsOnClock);
	Tests_Run("Run_Reward", Test_Reward);
	Tests_Run("Run_FormatClock", Test_FormatClock);
	Tests_Run("Run_EndLine", Test_EndLine);
	Tests_End();
}

static int Hundredths(float value)
{
	return RoundToNearest(value * 100.0);
}

void Test_KindOf()
{
	AssertEq("escort", Run_KindOf("@escort"), RUN_ESCORT);
	AssertEq("raid", Run_KindOf("@raid"), RUN_RAID);
	AssertEq("demolition", Run_KindOf("@demolition"), RUN_DEMOLITION);
	AssertEq("civilian", Run_KindOf("@civilian"), RUN_CIVILIAN);
	AssertEq("any case", Run_KindOf("@Escort"), RUN_ESCORT);
	AssertEq("a popfile", Run_KindOf("mvm_decoy_advanced"), RUN_NONE);
	AssertEq("no @", Run_KindOf("escort"), RUN_NONE);
	AssertEq("unknown run", Run_KindOf("@payload"), RUN_NONE);
	AssertEq("empty", Run_KindOf(""), RUN_NONE);
}

void Test_Next()
{
	AssertEq("idle arms", Run_Next(RunPhase_Idle, RunEvent_Arm), RunPhase_Armed);
	AssertEq("idle ignores a wave", Run_Next(RunPhase_Idle, RunEvent_WaveStart), RunPhase_Idle);
	AssertEq("armed goes live at the wave", Run_Next(RunPhase_Armed, RunEvent_WaveStart), RunPhase_Live);
	AssertEq("armed waits", Run_Next(RunPhase_Armed, RunEvent_Won), RunPhase_Armed);
	AssertEq("live is won", Run_Next(RunPhase_Live, RunEvent_Won), RunPhase_Over);
	AssertEq("live is lost", Run_Next(RunPhase_Live, RunEvent_Lost), RunPhase_Over);
	AssertEq("a failed wave ends it", Run_Next(RunPhase_Live, RunEvent_WaveFailed), RunPhase_Over);
	AssertEq("live stays live", Run_Next(RunPhase_Live, RunEvent_WaveStart), RunPhase_Live);
	AssertEq("cancel from armed", Run_Next(RunPhase_Armed, RunEvent_Cancel), RunPhase_Idle);
	AssertEq("cancel from live", Run_Next(RunPhase_Live, RunEvent_Cancel), RunPhase_Idle);
	AssertEq("next mission after the end", Run_Next(RunPhase_Over, RunEvent_NextMission), RunPhase_Idle);
	AssertTrue("over ends the mission", Run_EndsMission(RunPhase_Over));
	AssertFalse("live does not", Run_EndsMission(RunPhase_Live));
}

void Test_NoRestart()
{
	AssertEq("no wave start after the end", Run_Next(RunPhase_Over, RunEvent_WaveStart), RunPhase_Over);
	AssertEq("no re-arm after the end", Run_Next(RunPhase_Over, RunEvent_Arm), RunPhase_Over);
	AssertEq("no second result", Run_Next(RunPhase_Over, RunEvent_Won), RunPhase_Over);
	AssertEq("a failed wave changes nothing", Run_Next(RunPhase_Over, RunEvent_WaveFailed), RunPhase_Over);
}

void Test_HoldsReady()
{
	AssertTrue("over: readying up is held", Run_HoldsReady(RunPhase_Over, true, false));
	AssertFalse("over: unready is fine", Run_HoldsReady(RunPhase_Over, false, true));
	AssertFalse("over: already ready", Run_HoldsReady(RunPhase_Over, true, true));
	AssertFalse("armed: ready up to start", Run_HoldsReady(RunPhase_Armed, true, false));
	AssertFalse("idle", Run_HoldsReady(RunPhase_Idle, true, false));
}

void Test_ShowsWaves()
{
	AssertTrue("normal mission", Run_ShowsWaves(RunPhase_Idle));
	AssertFalse("armed", Run_ShowsWaves(RunPhase_Armed));
	AssertFalse("live", Run_ShowsWaves(RunPhase_Live));
	AssertFalse("over", Run_ShowsWaves(RunPhase_Over));
}

void Test_CapHit()
{
	AssertEq("8% of 1000", Hundredths(Run_CapHit(500.0, 1000, 0.08)), 8000);
	AssertEq("a small hit stays", Hundredths(Run_CapHit(30.0, 1000, 0.08)), 3000);
	AssertEq("x1000 hit", Hundredths(Run_CapHit(150000.0, 2000, 0.08)), 16000);
	AssertEq("off", Hundredths(Run_CapHit(500.0, 1000, 0.0)), 50000);
	AssertEq("no health", Hundredths(Run_CapHit(500.0, 0, 0.08)), 50000);
	AssertEq("whole health", Hundredths(Run_CapHit(5000.0, 1000, 1.0)), 100000);
}

void Test_CivilianHealth()
{
	AssertEq("1 defender", Run_CivilianHealth(1, 1.0), 800);
	AssertEq("nobody counts as 1", Run_CivilianHealth(0, 1.0), 800);
	AssertEq("4 defenders", Run_CivilianHealth(4, 1.0), 1400);
	AssertEq("at most 2000", Run_CivilianHealth(10, 1.0), 2000);
	AssertEq("x1000 damage", Run_CivilianHealth(4, 3.0), 4200);
	AssertEq("below 1 changes nothing", Run_CivilianHealth(4, 0.5), 1400);
}

void Test_StartUber()
{
	AssertEq("8 s", Hundredths(Run_StartUber(8.0)), 800);
	AssertEq("never under 8 s", Hundredths(Run_StartUber(3.0)), 800);
	AssertEq("a longer head start", Hundredths(Run_StartUber(12.0)), 1200);
}

void Test_SafeStart()
{
	AssertTrue("far and unseen", Run_SafeStart(1200.0, false));
	AssertTrue("just far enough", Run_SafeStart(900.0, false));
	AssertFalse("too close", Run_SafeStart(899.0, false));
	AssertFalse("seen", Run_SafeStart(5000.0, true));
}

void Test_CaptureRate()
{
	AssertEq("nobody", Hundredths(Run_CaptureRate(0)), 0);
	AssertEq("1", Hundredths(Run_CaptureRate(1)), 100);
	AssertEq("2", Hundredths(Run_CaptureRate(2)), 150);
	AssertEq("3", Hundredths(Run_CaptureRate(3)), 183);
	AssertEq("4", Hundredths(Run_CaptureRate(4)), 208);
	AssertEq("no faster past 4", Hundredths(Run_CaptureRate(6)), 208);
}

void Test_CaptureStep()
{
	AssertEq("1 defender, 10 s of 40", Hundredths(Run_CaptureStep(0.0, 1, 0, 10.0, 40.0, 20.0)), 25);
	AssertEq("2 defenders, faster", Hundredths(Run_CaptureStep(0.0, 2, 0, 8.0, 40.0, 20.0)), 30);
	AssertEq("a robot holds it", Hundredths(Run_CaptureStep(0.5, 3, 1, 10.0, 40.0, 20.0)), 50);
	AssertEq("empty drains", Hundredths(Run_CaptureStep(0.5, 0, 0, 5.0, 40.0, 20.0)), 25);
	AssertEq("never under 0", Hundredths(Run_CaptureStep(0.1, 0, 0, 5.0, 40.0, 20.0)), 0);
	AssertEq("never over 1", Hundredths(Run_CaptureStep(0.9, 4, 0, 10.0, 40.0, 20.0)), 100);
	AssertEq("no decay: empties", Hundredths(Run_CaptureStep(0.6, 0, 0, 0.25, 40.0, 0.0)), 0);
}

void Test_PointCount()
{
	AssertEq("too short", Run_PointCount(1499.0), 0);
	AssertEq("short: 3", Run_PointCount(1500.0), 3);
	AssertEq("one every 800", Run_PointCount(3300.0), 4);
	AssertEq("at most 5", Run_PointCount(9000.0), 5);
}

void Test_MarkAt()
{
	AssertEq("escort leg 1 of 3", RoundToNearest(Run_MarkAt(3000.0, 0, 3, 0.0)), 1000);
	AssertEq("escort last leg is the end", RoundToNearest(Run_MarkAt(3000.0, 2, 3, 0.0)), 3000);
	AssertEq("first sentry past 40%", RoundToNearest(Run_MarkAt(1000.0, 0, 3, 0.4)), 600);
	AssertEq("last sentry at the end", RoundToNearest(Run_MarkAt(1000.0, 2, 3, 0.4)), 1000);
	AssertEq("no marks", RoundToNearest(Run_MarkAt(1000.0, 0, 0, 0.4)), 1000);
}

void Test_TargetHealth()
{
	AssertEq("as designed", Run_TargetHealth(2000, 1.0), 2000);
	AssertEq("fewer defenders", Run_TargetHealth(2000, 0.5), 1000);
	AssertEq("x1000", Run_TargetHealth(2000, 4.0), 8000);
	AssertEq("no scale yet", Run_TargetHealth(2000, 0.0), 2000);
	AssertEq("never 0", Run_TargetHealth(0, 1.0), 1);
}

void Test_EngineerHealth()
{
	AssertEq("1 defender", Run_EngineerHealth(1, 1.0), 500);
	AssertEq("nobody counts as 1", Run_EngineerHealth(0, 1.0), 500);
	AssertEq("4 defenders", Run_EngineerHealth(4, 1.0), 800);
	AssertEq("at most 1200", Run_EngineerHealth(10, 1.0), 1200);
	AssertEq("x1000 damage", Run_EngineerHealth(4, 1.5), 1200);
	AssertEq("x1000 past the cap", Run_EngineerHealth(10, 2.0), 2400);
	AssertEq("below 1 changes nothing", Run_EngineerHealth(4, 0.5), 800);
}

void Test_EngineerSpotFits()
{
	AssertTrue("far, apart, near the route", Run_EngineerSpotFits(1500.0, 1.0e9, 300.0, false, true));
	AssertFalse("seen by a robot", Run_EngineerSpotFits(5000.0, 1.0e9, 300.0, true, true));
	AssertFalse("seen, small map pass too", Run_EngineerSpotFits(5000.0, 1.0e9, 300.0, true, false));
	AssertFalse("too close to the robots", Run_EngineerSpotFits(999.0, 1.0e9, 300.0, false, false));
	AssertTrue("just far enough", Run_EngineerSpotFits(1000.0, 700.0, 800.0, false, true));
	AssertFalse("strict: too close together", Run_EngineerSpotFits(1500.0, 699.0, 300.0, false, true));
	AssertFalse("strict: off the route", Run_EngineerSpotFits(1500.0, 1.0e9, 801.0, false, true));
	AssertTrue("strict: no route on the map", Run_EngineerSpotFits(1500.0, 1.0e9, -1.0, false, true));
	AssertTrue("small map: off the route", Run_EngineerSpotFits(1500.0, 450.0, 3000.0, false, false));
	AssertFalse("small map: still apart", Run_EngineerSpotFits(1500.0, 399.0, 300.0, false, false));
}

void Test_CivilianOutcome()
{
	AssertEq("all up, clock running", Run_CivilianOutcome(3, 3, false), 0);
	AssertEq("all up at the end", Run_CivilianOutcome(3, 3, true), 1);
	AssertEq("one down", Run_CivilianOutcome(2, 3, false), -1);
	AssertEq("one down at the end", Run_CivilianOutcome(2, 3, true), -1);
	AssertEq("none left", Run_CivilianOutcome(0, 3, false), -1);
}

void Test_CivilianSteps()
{
	AssertEq("start", Run_CivilianSteps(0.0, 480.0), 0);
	AssertEq("before a quarter", Run_CivilianSteps(119.0, 480.0), 0);
	AssertEq("a quarter", Run_CivilianSteps(120.0, 480.0), 1);
	AssertEq("half", Run_CivilianSteps(240.0, 480.0), 2);
	AssertEq("three quarters", Run_CivilianSteps(360.0, 480.0), 3);
	AssertEq("the end is the win, not a step", Run_CivilianSteps(480.0, 480.0), 3);
	AssertEq("no clock", Run_CivilianSteps(100.0, 0.0), 0);
}

void Test_WinsOnClock()
{
	AssertTrue("civilian", Run_WinsOnClock(RUN_CIVILIAN));
	AssertFalse("escort", Run_WinsOnClock(RUN_ESCORT));
	AssertFalse("raid", Run_WinsOnClock(RUN_RAID));
	AssertFalse("demolition", Run_WinsOnClock(RUN_DEMOLITION));
}

void Test_Reward()
{
	AssertEq("first step", Run_Reward(150, 0, 1000), 150);
	AssertEq("up to the cap", Run_Reward(500, 700, 1000), 300);
	AssertEq("at the cap", Run_Reward(150, 1000, 1000), 0);
	AssertEq("no cap", Run_Reward(500, 5000, 0), 500);
	AssertEq("nothing to pay", Run_Reward(0, 0, 1000), 0);
}

void Test_FormatClock()
{
	char clock[16];
	Run_FormatClock(545, clock, sizeof(clock));
	AssertStrEq("9:05", clock, "9:05");
	Run_FormatClock(600, clock, sizeof(clock));
	AssertStrEq("10:00", clock, "10:00");
	Run_FormatClock(-3, clock, sizeof(clock));
	AssertStrEq("never negative", clock, "0:00");
}

void Test_EndLine()
{
	char line[96];
	Run_EndLine(line, sizeof(line), "Escort", true, 18);
	AssertStrEq("won", line, "Escort won · next mission in 18 s");
	Run_EndLine(line, sizeof(line), "Raid", false, 5);
	AssertStrEq("lost", line, "Raid lost · next mission in 5 s");
	Run_EndLine(line, sizeof(line), "Demolition", true, 0);
	AssertStrEq("loading", line, "Demolition won · next mission is loading");
}
