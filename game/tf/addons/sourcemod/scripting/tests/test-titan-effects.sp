// Tests of titan-effects' AFK sprite rules (titan-effects/emote_pure.sp): the
// spawn race, the return path, the respawn and uncloak restores and the
// safety sweep. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-effects/emote_pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-effects",
	author = "Titan",
	description = "SourceMod tests of titan-effects/emote_pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-effects");
	Tests_Run("EmotePure_MayDraw equipped emotes", Test_EquippedAlwaysDraws);
	Tests_Run("EmotePure_MayDraw idle player", Test_IdleDraws);
	Tests_Run("Spawn race: back before the delayed draw", Test_SpawnRace);
	Tests_Run("Return path: sprite cleared and not redrawn", Test_ReturnPath);
	Tests_Run("Respawn and uncloak never restore the AFK sprite", Test_Restore);
	Tests_Run("Seen action beats a missed idle return", Test_SeenAction);
	Tests_Run("EmotePure_SweepClears", Test_Sweep);
	Tests_End();
}

void Test_EquippedAlwaysDraws()
{
	AssertTrue("idle", EmotePure_MayDraw(false, true, -1.0, EMOTE_AFK_GRACE));
	AssertTrue("not idle", EmotePure_MayDraw(false, false, -1.0, EMOTE_AFK_GRACE));
	AssertTrue("just acted", EmotePure_MayDraw(false, false, 0.0, EMOTE_AFK_GRACE));
}

void Test_IdleDraws()
{
	AssertTrue("idle, no action seen", EmotePure_MayDraw(true, true, -1.0, EMOTE_AFK_GRACE));
	AssertTrue("idle, last action long ago", EmotePure_MayDraw(true, true, 300.0, EMOTE_AFK_GRACE));
	AssertTrue("idle, exactly the grace", EmotePure_MayDraw(true, true, EMOTE_AFK_GRACE, EMOTE_AFK_GRACE));
}

// Spawn at t=0, idle check at t=2 queues the draw for t=3. The player moves
// at t=2.5, so the detector reports them back: the draw at t=3 is refused.
void Test_SpawnRace()
{
	AssertTrue("idle at the t=2 check", EmotePure_MayDraw(true, true, -1.0, EMOTE_AFK_GRACE));
	AssertFalse("back at the t=3 draw", EmotePure_MayDraw(true, false, -1.0, EMOTE_AFK_GRACE));
	AssertTrue("nothing kept, sweep clears", EmotePure_SweepClears(true, false, -1.0, EMOTE_AFK_GRACE));
}

// AFK with the sprite up, then the player moves: the return clears it, and
// neither a later draw nor the sweep brings it back while they play.
void Test_ReturnPath()
{
	AssertTrue("sweep clears a drawn sprite after return", EmotePure_SweepClears(true, false, -1.0, EMOTE_AFK_GRACE));
	AssertFalse("no redraw while playing", EmotePure_MayDraw(true, false, 5.0, EMOTE_AFK_GRACE));
	AssertFalse("sweep leaves an idle player alone", EmotePure_SweepClears(true, true, -1.0, EMOTE_AFK_GRACE));
	AssertFalse("sweep leaves equipped emotes alone", EmotePure_SweepClears(false, false, -1.0, EMOTE_AFK_GRACE));
}

// The live report: a Spy who keeps the AFK sprite after uncloaking and
// respawning. A kept AFK sprite is never restored as such.
void Test_Restore()
{
	AssertFalse("respawn does not restore a kept AFK sprite", EmotePure_RestoreOnSpawn(true, true));
	AssertTrue("respawn restores an equipped emote", EmotePure_RestoreOnSpawn(true, false));
	AssertFalse("respawn with nothing kept", EmotePure_RestoreOnSpawn(false, false));
	AssertFalse("uncloak while playing does not redraw it", EmotePure_MayDraw(true, false, -1.0, EMOTE_AFK_GRACE));
}

// The detector still says idle, but the player just dealt damage, built,
// disguised, taunted or chatted: no AFK sprite until the grace runs out.
void Test_SeenAction()
{
	AssertFalse("acted now", EmotePure_MayDraw(true, true, 0.0, EMOTE_AFK_GRACE));
	AssertFalse("acted 29 s ago", EmotePure_MayDraw(true, true, EMOTE_AFK_GRACE - 1.0, EMOTE_AFK_GRACE));
	AssertTrue("sweep clears it", EmotePure_SweepClears(true, true, 1.0, EMOTE_AFK_GRACE));
	AssertTrue("idle again after the grace", EmotePure_MayDraw(true, true, EMOTE_AFK_GRACE + 1.0, EMOTE_AFK_GRACE));
}

void Test_Sweep()
{
	AssertFalse("no AFK sprite", EmotePure_SweepClears(false, true, -1.0, EMOTE_AFK_GRACE));
	AssertFalse("idle, no action", EmotePure_SweepClears(true, true, -1.0, EMOTE_AFK_GRACE));
	AssertTrue("not idle", EmotePure_SweepClears(true, false, 400.0, EMOTE_AFK_GRACE));
}
