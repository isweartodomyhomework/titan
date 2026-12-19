// titan-legends: pure logic of the community target line (#871), no game
// calls, tested by tests/test-titan-legends-target.sp.

/** Time left as chat text: "2h 13m", "45m", "under a minute". */
void LegendTarget_FormatLeft(int seconds, char[] out, int maxlen)
{
	if (seconds < 60)
	{
		strcopy(out, maxlen, "under a minute");
		return;
	}
	int minutes = seconds / 60;
	if (minutes >= 60)
	{
		FormatEx(out, maxlen, "%dh %dm", minutes / 60, minutes % 60);
		return;
	}
	FormatEx(out, maxlen, "%dm", minutes);
}

/** A target the server knew (its turn's end) was replaced by another turn. */
bool LegendTarget_IsNewTurn(int knownEndsAt, int endsAt)
{
	return knownEndsAt > 0 && endsAt > 0 && endsAt != knownEndsAt;
}
