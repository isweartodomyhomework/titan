// titan-admin: live test suite (test build only, `#if defined TITAN_LIVETEST`;
// docs/game/LIVE-TESTS.md). `sm_titantest_ipmask`: every IPv4 address in a
// staff log line or a ban reason becomes `[address]` (IpBans_Redact,
// Bans_Reason), the same texts the website's `hideIps` checks. Addresses are
// from the documentation ranges. `sm_titantest_rtdguard`: which `sm_forcertd`
// perk queries name a perk of `sm_rtd2_disabled` (RtdGuard_IsDisabled, #728).

void LiveTest_Init()
{
	RegServerCmd("sm_titantest_ipmask", Command_LiveTestIpMask, "Live test: addresses in staff logs and ban reasons are hidden");
	RegServerCmd("sm_titantest_rtdguard", Command_LiveTestRtdGuard, "Live test: staff cannot force a disabled RTD perk");
}

static void LiveTest_Redacted(const char[] input, const char[] expected)
{
	char text[256];
	strcopy(text, sizeof(text), input);
	IpBans_Redact(text, sizeof(text));
	if (!StrEqual(text, expected))
	{
		TitanTest_Fail(text, "log line: %s", expected);
		return;
	}
	TitanTest_Check(true, "log line: %s", expected);
}

public Action Command_LiveTestIpMask(int args)
{
	TitanTest_Begin("ipmask");
	LiveTest_Redacted("\"Mod<2><[U:1:1]><>\" console command (sm_rcon addip 0 192.0.2.10)",
		"\"Mod<2><[U:1:1]><>\" console command (sm_rcon addip 0 [address])");
	LiveTest_Redacted("\"Mod<2><[U:1:1]><>\" added ban (minutes \"0\") (ip \"203.0.113.7\") (reason \"alt\")",
		"\"Mod<2><[U:1:1]><>\" added ban (minutes \"0\") (ip \"[address]\") (reason \"alt\")");
	LiveTest_Redacted("same as 192.0.2.10 and 198.51.100.255:27015, ip192.0.2.4.",
		"same as [address] and [address]:27015, ip[address].");
	LiveTest_Redacted("192.0.2.4", "[address]");
	// Not an address: a fourth group of four digits, a first group of four, three groups.
	LiveTest_Redacted("version 1.12.0.7210, 1234.1.2.3, 1.2.3, STEAM_0:1:23",
		"version 1.12.0.7210, 1234.1.2.3, 1.2.3, STEAM_0:1:23");
	char reason[256];
	Bans_Reason("  evading, was on 192.0.2.10 and 203.0.113.7  ", reason, sizeof(reason));
	TitanTest_Check(StrEqual(reason, "evading, was on [address] and [address]"), "ban reason: no address (%s)", reason);
	Bans_Reason("   ", reason, sizeof(reason));
	TitanTest_Check(StrEqual(reason, "No reason given"), "ban reason: never empty");
	char tight[12];
	strcopy(tight, sizeof(tight), "x 192.0.2.10");
	IpBans_Redact(tight, sizeof(tight));
	TitanTest_Check(StrEqual(tight, "x [address]"), "an address cut short by the buffer is still hidden (%s)", tight);
	TitanTest_End();
	return Plugin_Handled;
}

static void LiveTest_RtdGuard(const char[] list, const char[] query, bool expected)
{
	TitanTest_Check(RtdGuard_IsDisabled(list, query) == expected, "\"%s\" with sm_rtd2_disabled \"%s\": %s", query, list, expected ? "refused" : "allowed");
}

public Action Command_LiveTestRtdGuard(int args)
{
	TitanTest_Begin("rtdguard");
	LiveTest_RtdGuard("frozen", "frozen", true);
	LiveTest_RtdGuard("frozen", "Frozen", true);
	LiveTest_RtdGuard("frozen", "froz", true);
	LiveTest_RtdGuard("godmode, frozen", " frozen ", true);
	LiveTest_RtdGuard("frozen", "fr", false);
	LiveTest_RtdGuard("frozen", "godmode", false);
	LiveTest_RtdGuard("frozen", "", false);
	LiveTest_RtdGuard("", "frozen", false);
	LiveTest_RtdGuard(",,", "frozen", false);
	TitanTest_End();
	return Plugin_Handled;
}
