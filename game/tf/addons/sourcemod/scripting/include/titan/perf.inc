// Command timings (#41): how long a player waits between an in-game command and
// what it shows or does. One line per measured step in logs/titan-perf.log:
//
//   <command> <path> <ms>
//
// path `cache`  the answer came from plugin memory (the target is under 50 ms),
//      `api`    the plugin waited on the backend (a read, or an event's result),
//      `bg`     a background write or refresh nobody waits on (the old wait of a
//               command that is now served from cache).
//
// Usage: float t = GetEngineTime(); ... TitanPerf_Log("inv", "cache", t);
// For a wait across callbacks, keep the start time with the request (a pack or
// a per-client float) and log in the callback.
#if defined _titan_perf_included
 #endinput
#endif
#define _titan_perf_included

/** Milliseconds since `startedAt` (a GetEngineTime() value). */
stock float TitanPerf_Ms(float startedAt)
{
	return (GetEngineTime() - startedAt) * 1000.0;
}

/** Append "<command> <path> <ms>" to logs/titan-perf.log. */
stock void TitanPerf_Log(const char[] command, const char[] path, float startedAt)
{
	static char s_File[PLATFORM_MAX_PATH];
	if (s_File[0] == '\0')
	{
		BuildPath(Path_SM, s_File, sizeof(s_File), "logs/titan-perf.log");
	}
	LogToFileEx(s_File, "%s %s %.1f", command, path, TitanPerf_Ms(startedAt));
}
