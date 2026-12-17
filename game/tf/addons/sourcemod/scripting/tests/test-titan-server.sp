// Tests of titan-server's pure decisions (titan-server/pure.sp): when the
// welcome window opens on join, and which weapons nobody holds. Run by
// `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-server/pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-server",
	author = "Titan",
	description = "SourceMod tests of titan-server/pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-server");
	Tests_Run("Join_ShouldWelcome first spawn", Test_WelcomeFirstSpawn);
	Tests_Run("Join_ShouldWelcome once per connection", Test_WelcomeOnce);
	Tests_Run("Join_ShouldWelcome not for bots", Test_WelcomeNoBots);
	Tests_Run("Join_ShouldWelcome after the class menu", Test_WelcomeAfterClass);
	Tests_Run("Join_ShouldWelcome turned off", Test_WelcomeOff);
	Tests_Run("Fixes_IsOrphanWeapon left in the world", Test_OrphanWeapon);
	Tests_Run("Fixes_IsOrphanWeapon held or a disguise", Test_OrphanWeaponNot);
	Tests_End();
}

void Test_OrphanWeapon()
{
	AssertTrue("no owner, no holder, no parent, solid box, drawn", Fixes_IsOrphanWeapon(-1, -1, -1, 2, 128));
	AssertTrue("solid vphysics, no effects", Fixes_IsOrphanWeapon(-1, -1, -1, 6, 0));
}

void Test_OrphanWeaponNot()
{
	AssertFalse("owned by a player", Fixes_IsOrphanWeapon(5, 5, 5, 0, 129));
	AssertFalse("holder set, owner entity gone", Fixes_IsOrphanWeapon(-1, 5, -1, 2, 0));
	AssertFalse("parented", Fixes_IsOrphanWeapon(-1, -1, 7, 2, 0));
	AssertFalse("Spy disguise weapon (not solid, not drawn)", Fixes_IsOrphanWeapon(-1, -1, -1, 0, 176));
	AssertFalse("not solid", Fixes_IsOrphanWeapon(-1, -1, -1, 0, 0));
	AssertFalse("not drawn", Fixes_IsOrphanWeapon(-1, -1, -1, 2, 32));
}

void Test_WelcomeFirstSpawn()
{
	AssertTrue("RED, class, alive", Join_ShouldWelcome(true, true, 42, 0, 2, 1, true));
	AssertTrue("BLU, class, alive", Join_ShouldWelcome(true, true, 42, 0, 3, 9, true));
}

void Test_WelcomeOnce()
{
	AssertFalse("same userid again (respawn, map change)", Join_ShouldWelcome(true, true, 42, 42, 2, 1, true));
	AssertTrue("new userid in the slot (reconnect)", Join_ShouldWelcome(true, true, 43, 42, 2, 1, true));
	AssertFalse("no userid", Join_ShouldWelcome(true, true, 0, 0, 2, 1, true));
}

void Test_WelcomeNoBots()
{
	AssertFalse("bot, SourceTV or replay", Join_ShouldWelcome(true, false, 42, 0, 2, 1, true));
}

void Test_WelcomeAfterClass()
{
	AssertFalse("unassigned", Join_ShouldWelcome(true, true, 42, 0, 0, 1, true));
	AssertFalse("spectator", Join_ShouldWelcome(true, true, 42, 0, 1, 1, true));
	AssertFalse("no class yet (class menu open)", Join_ShouldWelcome(true, true, 42, 0, 2, 0, true));
	AssertFalse("dead", Join_ShouldWelcome(true, true, 42, 0, 2, 1, false));
}

void Test_WelcomeOff()
{
	AssertFalse("titan_join_welcome 0", Join_ShouldWelcome(false, true, 42, 0, 2, 1, true));
}
