// Tests of the giant robot rule (include/titan/giant.inc, #812): a giant is a
// robot with TF2's miniboss flag or a giant's size, whatever its name, and a
// Sentry Buster is none. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/giant>

public Plugin myinfo =
{
	name = "Titan tests: titan giant",
	author = "Titan",
	description = "SourceMod tests of include/titan/giant.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-giant");
	Tests_Run("Titan_IsGiantBy miniboss flag", Test_MiniBoss);
	Tests_Run("Titan_IsGiantBy giant size without the flag", Test_Size);
	Tests_Run("Titan_IsGiantBy plain robots", Test_Plain);
	Tests_Run("Titan_IsGiantBy Sentry Buster", Test_Buster);
	Tests_End();
}

void Test_MiniBoss()
{
	// A custom popfile's giant named "Big Heavy Bob": the flag is enough.
	AssertTrue("flag, stock giant size", Titan_IsGiantBy(true, 1.75, false));
	AssertTrue("flag, normal size", Titan_IsGiantBy(true, 1.0, false));
}

void Test_Size()
{
	AssertTrue("1.75 (TF2's giant size)", Titan_IsGiantBy(false, 1.75, false));
	AssertTrue("1.5 (the threshold)", Titan_IsGiantBy(false, TITAN_GIANT_MIN_SCALE, false));
	AssertTrue("2.5", Titan_IsGiantBy(false, 2.5, false));
}

void Test_Plain()
{
	// A normal robot named "Giant Slayer" is no giant: the name is never read.
	AssertFalse("normal size", Titan_IsGiantBy(false, 1.0, false));
	AssertFalse("a little bigger", Titan_IsGiantBy(false, 1.3, false));
	AssertFalse("small", Titan_IsGiantBy(false, 0.5, false));
}

void Test_Buster()
{
	AssertFalse("miniboss and big", Titan_IsGiantBy(true, 1.75, true));
	AssertFalse("normal size", Titan_IsGiantBy(false, 1.0, true));
}
