// Tests of the Defend the Fort team contract's rules (titan-missions/sidequest-fort-rules.sp,
// #1290): health and its damage factor, the per-hit and per-second caps, the siege, the Sentry
// Buster, the alert, the result, and how it plays (each team its own fort on PvP).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-missions/sidequest-rules.sp"
#include "../titan-missions/sidequest-rules-race.sp"
#include "../titan-missions/sidequest-rules-duel.sp"
#include "../titan-missions/sidequest-fort-rules.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-missions fort",
	author = "Titan",
	description = "SourceMod tests of titan-missions/sidequest-fort-rules.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-missions-sq-fort");
	Tests_Run("SideQuest_FortHealth", Test_Health);
	Tests_Run("SideQuest_FortFactor", Test_Factor);
	Tests_Run("SideQuest_FortHit", Test_Hit);
	Tests_Run("SideQuest_FortNear", Test_Near);
	Tests_Run("SideQuest_FortSiege", Test_Siege);
	Tests_Run("SideQuest_FortBusterHit", Test_Buster);
	Tests_Run("SideQuest_FortHeavy", Test_Heavy);
	Tests_Run("SideQuest_FortResult", Test_Result);
	Tests_Run("kind id and play mode", Test_Kind);
	Tests_End();
}

void Test_Health()
{
	AssertEq("no defenders counts one", SideQuest_FortHealth(0, 1.0), 3000);
	AssertEq("one defender", SideQuest_FortHealth(1, 1.0), 3000);
	AssertEq("six defenders", SideQuest_FortHealth(6, 1.0), 5500);
	AssertEq("capped", SideQuest_FortHealth(24, 1.0), 8000);
	AssertEq("factor below 1 counts 1", SideQuest_FortHealth(6, 0.5), 5500);
	AssertEq("x1000, full server", SideQuest_FortHealth(12, 11.0), 88000);
}

void Test_Factor()
{
	AssertTrue("stock", SideQuest_FortFactor(0.0, false, false, 1.0) == 1.0);
	AssertTrue("x1000", SideQuest_FortFactor(0.0, true, false, 1.0) == SQ_FORT_X1000);
	AssertTrue("setting wins", SideQuest_FortFactor(3.0, true, true, 2.0) == 3.0);
	AssertTrue("MvM robots hit harder", SideQuest_FortFactor(0.0, false, true, 2.0) == 2.0);
	AssertTrue("PvP ignores the robots", SideQuest_FortFactor(0.0, false, false, 2.0) == 1.0);
	AssertTrue("x1000 MvM", SideQuest_FortFactor(0.0, true, true, 2.0) == SQ_FORT_X1000 * 2.0);
}

void Test_Hit()
{
	AssertEq("small hit", SideQuest_FortHit(50.0, 88000, 0.02, -1.0), 50);
	AssertEq("x1000 melee capped at 2 percent", SideQuest_FortHit(65000.0, 88000, 0.02, -1.0), 1760);
	AssertEq("no hit cap", SideQuest_FortHit(65000.0, 88000, 0.0, -1.0), 65000);
	AssertEq("per-second room", SideQuest_FortHit(1000.0, 88000, 0.02, 300.0), 300);
	AssertEq("no room left", SideQuest_FortHit(1000.0, 88000, 0.02, 0.0), 0);
	AssertEq("no damage", SideQuest_FortHit(0.0, 88000, 0.02, -1.0), 0);
}

void Test_Near()
{
	AssertTrue("small hatch", SideQuest_FortNear(32.0) == 160.0);
	AssertTrue("big hatch", SideQuest_FortNear(128.0) == 224.0);
}

void Test_Siege()
{
	AssertTrue("no time", SideQuest_FortSiege(3.0, 2.0, 1, 1.0, 0.0) == 0.0);
	AssertTrue("one in reach", SideQuest_FortSiege(1.0, 0.0, 0, 1.0, 1.0) == SQ_FORT_HIT_DPS);
	AssertTrue("a giant in reach", SideQuest_FortSiege(SideQuest_FortWeight(true), 0.0, 0, 1.0, 1.0) == SQ_FORT_HIT_DPS * SQ_FORT_GIANT);
	AssertTrue("a tank", SideQuest_FortSiege(0.0, 0.0, 1, 1.0, 0.5) == SQ_FORT_TANK_DPS * 0.5);
	AssertTrue("factor", SideQuest_FortSiege(0.0, 1.0, 0, 11.0, 1.0) == SQ_FORT_SHOOT_DPS * 11.0);
}

void Test_Buster()
{
	AssertEq("close", SideQuest_FortBusterHit(100.0, 10000), 2000);
	AssertEq("too far", SideQuest_FortBusterHit(400.0, 10000), 0);
	AssertEq("no fort", SideQuest_FortBusterHit(100.0, 0), 0);
}

void Test_Heavy()
{
	AssertFalse("a scratch", SideQuest_FortHeavy(100, 10000, 0.1));
	AssertTrue("a tenth", SideQuest_FortHeavy(1000, 10000, 0.1));
	AssertFalse("nothing lost", SideQuest_FortHeavy(0, 10000, 0.1));
}

void Test_Result()
{
	AssertEq("going on", SideQuest_FortResult(500, false, true), 0);
	AssertEq("fell", SideQuest_FortResult(0, false, true), -1);
	AssertEq("stood", SideQuest_FortResult(500, true, true), 1);
	AssertEq("clock ran out in setup", SideQuest_FortResult(500, true, false), -1);
}

void Test_Kind()
{
	AssertEq("id", SideQuest_KindFromId("fort"), SQ_KIND_FORT);
	AssertFalse("not MvM only", SideQuest_MvMOnly(SQ_KIND_FORT));
	AssertEq("PvP: each team its own fort", SideQuest_PlayMode(SQ_KIND_FORT, true, false), SQ_MODE_RACE);
	AssertEq("one-team server (MvM): one team", SideQuest_PlayMode(SQ_KIND_FORT, false, false), SQ_MODE_TEAM);
	AssertEq("counts percent (#1277)", SideQuest_RaceScoreUnit(SQ_KIND_FORT), SQ_SCORE_PERCENT);
}
