// Tests of the name tag rules (titan-chat/nametags-pure.sp, #1139): colour
// codes taken out or turned into chat switches, which tags fit next to the
// name (counted in words, as the site counts them) and when the codes stay.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/common/string>

#include "harness.sp"
#include "../titan-chat/nametags-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-chat name tags",
	author = "Titan",
	description = "SourceMod tests of titan-chat/nametags-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-chat-nametags");
	Tests_Run("NameTags_StripCodes", Test_StripCodes);
	Tests_Run("NameTags_ColorCodes", Test_ColorCodes);
	Tests_Run("NameTags_FitSizes", Test_FitSizes);
	Tests_Run("NameTags_KeepCodes", Test_KeepCodes);
	Tests_End();
}

void Test_StripCodes()
{
	char tag[160];
	strcopy(tag, sizeof(tag), "#5773f1Bl#6a74eea#7374ecck Knight");
	NameTags_StripCodes(tag);
	AssertStrEq("gradient tag keeps its words", tag, "Black Knight");
	strcopy(tag, sizeof(tag), "#zzzzzzWinter");
	NameTags_StripCodes(tag);
	AssertStrEq("not a colour code: kept", tag, "#zzzzzzWinter");
	strcopy(tag, sizeof(tag), "C#");
	NameTags_StripCodes(tag);
	AssertStrEq("a lone # is kept", tag, "C#");
}

void Test_ColorCodes()
{
	char tag[160];
	strcopy(tag, sizeof(tag), "#5773f1Bl#6a74eea");
	NameTags_ColorCodes(tag);
	AssertStrEq("codes become chat switches", tag, "\x075773f1Bl\x076a74eea");
}

void Test_FitSizes()
{
	bool front, back;
	NameTags_FitSizes(16, 12, 0, front, back);
	AssertTrue("front tag next to a 16 byte name", front);
	AssertFalse("no back tag", back);
	NameTags_FitSizes(10, 10, 10, front, back);
	AssertTrue("both fit: front", front);
	AssertTrue("both fit: back", back);
	NameTags_FitSizes(30, 20, 10, front, back);
	AssertFalse("front too long", front);
	AssertTrue("back alone fits", back);
	NameTags_FitSizes(40, 12, 0, front, back);
	AssertFalse("name too long for the tag", front);
	NameTags_FitSizes(32, 0, 0, front, back);
	AssertFalse("no tags: front", front);
	AssertFalse("no tags: back", back);
}

void Test_KeepCodes()
{
	AssertTrue("short coded tag keeps its colours", NameTags_KeepCodes(16, 40, 0));
	AssertTrue("at the limit", NameTags_KeepCodes(16, 95, 0));
	AssertFalse("past the limit: one colour", NameTags_KeepCodes(16, 96, 0));
	AssertTrue("nothing shown", NameTags_KeepCodes(16, 0, 0));
}
