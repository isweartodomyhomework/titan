// Tests of the community target line's pure logic (titan-legends/target-pure.sp):
// the time left as text and when a new turn starts. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-legends/target-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-legends target",
	author = "Titan",
	description = "SourceMod tests of titan-legends/target-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-legends-target");
	Tests_Run("LegendTarget_FormatLeft", Test_FormatLeft);
	Tests_Run("LegendTarget_IsNewTurn", Test_IsNewTurn);
	Tests_End();
}

void Test_FormatLeft()
{
	char out[32];
	LegendTarget_FormatLeft(0, out, sizeof(out));
	AssertStrEq("zero", out, "under a minute");
	LegendTarget_FormatLeft(59, out, sizeof(out));
	AssertStrEq("59 s", out, "under a minute");
	LegendTarget_FormatLeft(60, out, sizeof(out));
	AssertStrEq("one minute", out, "1m");
	LegendTarget_FormatLeft(45 * 60 + 30, out, sizeof(out));
	AssertStrEq("45 minutes", out, "45m");
	LegendTarget_FormatLeft(3600, out, sizeof(out));
	AssertStrEq("one hour", out, "1h 0m");
	LegendTarget_FormatLeft(2 * 3600 + 13 * 60 + 5, out, sizeof(out));
	AssertStrEq("2h 13m", out, "2h 13m");
}

void Test_IsNewTurn()
{
	AssertFalse("nothing known", LegendTarget_IsNewTurn(0, 1000));
	AssertFalse("same turn", LegendTarget_IsNewTurn(1000, 1000));
	AssertTrue("next turn", LegendTarget_IsNewTurn(1000, 4600));
	AssertFalse("no target", LegendTarget_IsNewTurn(1000, 0));
}
