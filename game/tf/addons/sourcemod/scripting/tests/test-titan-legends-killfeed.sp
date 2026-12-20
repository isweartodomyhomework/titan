// Tests of the legend kill feed's pure logic (titan-legends/killfeed-pure.sp):
// each legend's text and stock icon by roster power, the giant mark of a kill
// on a legend and the chat line's count. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-legends/killfeed-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-legends killfeed",
	author = "Titan",
	description = "SourceMod tests of titan-legends/killfeed-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-legends-killfeed");
	Tests_Run("KillFeed_Row", Test_Row);
	Tests_Run("KillFeed_Text", Test_Text);
	Tests_Run("KillFeed_Icon", Test_Icon);
	Tests_Run("KillFeed_VictimFlags", Test_VictimFlags);
	Tests_Run("KillFeed_More", Test_More);
	Tests_End();
}

void Test_Row()
{
	AssertEq("kritzkrieg", KillFeed_Row("kritzkrieg"), 0);
	AssertEq("cloak", KillFeed_Row("cloak"), 6);
	AssertEq("larper", KillFeed_Row("larper"), 2);
	AssertEq("old key barrage is larper", KillFeed_Row("barrage"), 2);
	AssertEq("unknown", KillFeed_Row("sentryNest"), -1);
	AssertEq("empty", KillFeed_Row(""), -1);
}

void Test_Text()
{
	char out[KILLFEED_TEXT_BYTES];
	KillFeed_Text("arrowVolley", out, sizeof(out));
	AssertStrEq("Leeroy", out, "Hunter's Mark");
	KillFeed_Text("mimic", out, sizeof(out));
	AssertStrEq("Eightsheer", out, "Purple Inferno");
	KillFeed_Text("barrage", out, sizeof(out));
	AssertStrEq("Lecubon", out, "The Larper");
	KillFeed_Text("kritzkrieg", out, sizeof(out));
	AssertStrEq("Jun", out, "Nuclear Option");
	KillFeed_Text("rocketJump", out, sizeof(out));
	AssertStrEq("unknown", out, "");
}

void Test_Icon()
{
	char out[KILLFEED_TEXT_BYTES];
	KillFeed_Icon("arrowVolley", out, sizeof(out));
	AssertStrEq("Leeroy", out, "eyeball_rocket");
	KillFeed_Icon("cloak", out, sizeof(out));
	AssertStrEq("fk456", out, "spellbook_teleport");
	KillFeed_Icon("rocketJump", out, sizeof(out));
	AssertStrEq("unknown", out, KILLFEED_DEATH_ICON);
}

void Test_VictimFlags()
{
	AssertEq("none", KillFeed_VictimFlags(0), 0x200);
	AssertEq("keeps the game's flags", KillFeed_VictimFlags(0x20 | 0x1), 0x221);
	AssertEq("already a giant", KillFeed_VictimFlags(0x200), 0x200);
}

void Test_More()
{
	char out[24];
	KillFeed_More(1, out, sizeof(out));
	AssertStrEq("one kill", out, "");
	KillFeed_More(4, out, sizeof(out));
	AssertStrEq("four kills", out, " and 3 more");
}
