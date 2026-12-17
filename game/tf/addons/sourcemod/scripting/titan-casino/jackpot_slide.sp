// titan-casino: the jackpot draw on screen (issue #687).
//
// A row of the entrants' names slides left under a pointer, like the strip of
// the website draw (apps/web/src/components/coinflip/jackpot-draw.tsx): it
// glides while the server picks the winner, then runs down with the same
// ease-out (`pot-land` in apps/web/src/arcade.css) and stops on the winner.
// The winner comes from the server's draw result; this only shows it. One
// 0.1 s timer drives it, and the HUD and the tick go out only when the row
// moves, so no viewer gets more than 10 updates a second.

#define SLIDE_FRAME        0.1    // seconds per frame
#define SLIDE_GLIDE_MIN    1.0    // glide at least this long before it runs down
#define SLIDE_GLIDE_MAX    45.0   // no result by then (draw retries): stop gliding
#define SLIDE_LAND_SECONDS 5.2    // LAND_MS of the website draw
#define SLIDE_LAND_X1      0.12   // pot-land: cubic-bezier(0.12, 0.62, 0.08, 1)
#define SLIDE_LAND_Y1      0.62
#define SLIDE_LAND_X2      0.08
#define SLIDE_LAND_Y2      1.0
#define SLIDE_MIN_TRAVEL   10     // names that pass the pointer while it runs down
#define SLIDE_SIDE         2      // names shown on each side of the pointer
#define SLIDE_NAME_CHARS   12
#define SLIDE_NAME_BYTES   24     // and bytes: the last frame of five names stays under the 218-byte HUD limit
#define SLIDE_HOLD         3.0    // a frame stays up until the next one replaces it
#define SLIDE_WON_HOLD     5.0

enum SlidePhase
{
	Slide_Idle = 0,
	Slide_Gliding,
	Slide_Waiting,    // glided SLIDE_GLIDE_MAX without a result; the timer is off
	Slide_Landing
}

static SlidePhase s_Phase;
static Handle s_hSlideTimer;
static Handle s_hSlideHud;
static char s_SlideNames[MAXPLAYERS + 1][48];
static char s_SlideSteamIds[MAXPLAYERS + 1][32];
static int s_SlideCount;
static int s_Viewers[MAXPLAYERS + 1];   // userids of the entrants who watch
static int s_ViewerCount;
static int s_Cell;                      // tape cell under the pointer (name s_Cell % count)
static int s_Shown;                     // cell of the last frame sent, -1: none yet
static float s_StartedAt;
static bool s_LandPending;
static int s_Winner;                    // index of the winner's name
static int s_Target;                    // cell of the winner it stops on
static float s_From;
static float s_To;
static int s_Frame;

/** Forget the draw on screen (round reset, map end). The timer stops on its next tick. */
void Slide_Stop()
{
	if (s_Phase != Slide_Idle)
	{
		Slide_Clear();
	}
	s_Phase = Slide_Idle;
	s_hSlideTimer = null;
	s_SlideCount = 0;
	s_ViewerCount = 0;
	s_LandPending = false;
}

/** An entrant on the row; `watch` also shows them the draw. */
void Slide_AddEntrant(int client, const char[] steamId, bool watch)
{
	if (s_SlideCount > MAXPLAYERS)
	{
		return;
	}
	GetClientName(client, s_SlideNames[s_SlideCount], sizeof(s_SlideNames[]));
	Slide_FitName(s_SlideNames[s_SlideCount], sizeof(s_SlideNames[]));
	strcopy(s_SlideSteamIds[s_SlideCount], sizeof(s_SlideSteamIds[]), steamId);
	s_SlideCount++;
	if (watch)
	{
		s_Viewers[s_ViewerCount++] = GetClientUserId(client);
	}
}

/** Control bytes (below 0x20, such as a line break) become spaces: a name stays on its line. */
void Slide_CleanName(char[] name)
{
	for (int i = 0; name[i] != '\0'; i++)
	{
		if ((name[i] & 0xFF) < 0x20)
		{
			name[i] = ' ';
		}
	}
}

/** A name on the row: SLIDE_NAME_CHARS characters and about SLIDE_NAME_BYTES bytes, cut on a whole character. */
static void Slide_FitName(char[] name, int maxlen)
{
	Slide_CleanName(name);
	Titan_Truncate(name, maxlen, SLIDE_NAME_CHARS);
	if (strlen(name) <= SLIDE_NAME_BYTES + 3)
	{
		return;
	}
	// Back up over UTF-8 continuation bytes (10xxxxxx) to the start of a character.
	int cut = SLIDE_NAME_BYTES;
	while (cut > 0 && (name[cut] & 0xC0) == 0x80)
	{
		cut--;
	}
	name[cut] = '\0';
	StrCat(name, maxlen, "...");
}

/** Start gliding with the entrants added since the last Slide_Stop. */
void Slide_Start(Handle hud)
{
	s_hSlideHud = hud;
	s_Phase = Slide_Gliding;
	s_Cell = SLIDE_SIDE;
	s_Shown = -1;
	s_StartedAt = GetEngineTime();
	s_LandPending = false;
	s_hSlideTimer = CreateTimer(SLIDE_FRAME, Timer_Slide, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** The server named the winner: run down and stop on them, then Jackpot_OnSlideLanded. */
void Slide_Land(const char[] steamId, const char[] name)
{
	if (s_Phase == Slide_Idle || s_Phase == Slide_Landing || s_LandPending)
	{
		return;
	}
	int winner = -1;
	for (int i = 0; i < s_SlideCount && winner < 0; i++)
	{
		if (steamId[0] != '\0' && StrEqual(s_SlideSteamIds[i], steamId))
		{
			winner = i;
		}
	}
	if (winner < 0 && s_SlideCount <= MAXPLAYERS)
	{
		// Not on the row (left before the draw): put them on it.
		winner = s_SlideCount++;
		strcopy(s_SlideNames[winner], sizeof(s_SlideNames[]), name);
		Slide_FitName(s_SlideNames[winner], sizeof(s_SlideNames[]));
		s_SlideSteamIds[winner][0] = '\0';
	}
	s_Winner = winner < 0 ? 0 : winner;
	s_LandPending = true;
	if (s_Phase == Slide_Waiting)
	{
		// The glide had given up (a late result): start the timer again.
		s_Phase = Slide_Gliding;
		s_hSlideTimer = CreateTimer(SLIDE_FRAME, Timer_Slide, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

/** The first cell at least SLIDE_MIN_TRAVEL ahead of `cell` that holds name `winner`. */
static int Slide_TargetCell(int cell, int winner, int count)
{
	int target = cell + SLIDE_MIN_TRAVEL;
	return target + ((winner - target % count) % count + count) % count;
}

public Action Timer_Slide(Handle timer)
{
	if (timer != s_hSlideTimer || s_Phase == Slide_Idle || s_Phase == Slide_Waiting)
	{
		return Plugin_Stop;
	}
	float elapsed = GetEngineTime() - s_StartedAt;
	if (s_Phase == Slide_Gliding)
	{
		if (s_LandPending && elapsed >= SLIDE_GLIDE_MIN)
		{
			s_Phase = Slide_Landing;
			s_Frame = 0;
			s_Target = Slide_TargetCell(s_Cell, s_Winner, s_SlideCount);
			s_From = float(s_Cell) + 0.5;
			// Not dead centre: somewhere in the middle of the winner's cell (pot-strip).
			s_To = float(s_Target) + 0.2 + 0.6 * GetURandomFloat();
		}
		else if (!s_LandPending && elapsed >= SLIDE_GLIDE_MAX)
		{
			Slide_Clear();
			s_Phase = Slide_Waiting;
			s_hSlideTimer = null;
			return Plugin_Stop;
		}
		else
		{
			s_Cell++;
			Slide_Show(false, false);
			return Plugin_Continue;
		}
	}
	s_Frame++;
	int frames = RoundToNearest(SLIDE_LAND_SECONDS / SLIDE_FRAME);
	s_Cell = Slide_LandCell(s_From, s_To, s_Frame, frames);
	if (s_Frame < frames)
	{
		Slide_Show(false, true);
		return Plugin_Continue;
	}
	// Landed first: the round settles even if the last frame cannot be sent.
	s_Cell = s_Target;
	s_Phase = Slide_Idle;
	s_hSlideTimer = null;
	Jackpot_OnSlideLanded();
	Slide_Show(true, false);
	return Plugin_Stop;
}

/** Cell under the pointer at landing frame `frame` of `frames` (ease-out from `from` to `to`). */
static int Slide_LandCell(float from, float to, int frame, int frames)
{
	float t = float(frame) / float(frames);
	return RoundToFloor(from + (to - from) * Slide_Ease(t));
}

/** pot-land: x(s) = t solved by bisection, then y(s). */
static float Slide_Ease(float t)
{
	float lo = 0.0;
	float hi = 1.0;
	for (int i = 0; i < 24; i++)
	{
		float s = (lo + hi) / 2.0;
		if (Slide_Bezier(s, SLIDE_LAND_X1, SLIDE_LAND_X2) < t)
		{
			lo = s;
		}
		else
		{
			hi = s;
		}
	}
	return Slide_Bezier((lo + hi) / 2.0, SLIDE_LAND_Y1, SLIDE_LAND_Y2);
}

static float Slide_Bezier(float s, float p1, float p2)
{
	float u = 1.0 - s;
	return 3.0 * u * u * s * p1 + 3.0 * u * s * s * p2 + s * s * s;
}

/** Send the row when it moved (`won`: the final frame, always sent). */
static void Slide_Show(bool won, bool tick)
{
	if ((s_Cell == s_Shown && !won) || s_SlideCount == 0)
	{
		return;
	}
	s_Shown = s_Cell;
	char row[256];
	Slide_Row(won, row, sizeof(row));
#if defined JACKPOT_SLIDE_TEST
	char line[256];
	strcopy(line, sizeof(line), row);
	ReplaceString(line, sizeof(line), "\n", " | ");
	LogMessage("[slide] t=%.2f %s %s", GetEngineTime() - s_StartedAt, won ? "WON" : (tick ? "LAND" : "GLIDE"), line);
#endif
	if (won)
	{
		SetHudTextParams(-1.0, 0.3, SLIDE_WON_HOLD, 255, 215, 0, 255);
	}
	else
	{
		SetHudTextParams(-1.0, 0.3, SLIDE_HOLD, 255, 255, 255, 255);
	}
	for (int i = 0; i < s_ViewerCount; i++)
	{
		int client = GetClientOfUserId(s_Viewers[i]);
		if (client == 0 || !IsClientInGame(client) || !Casino_NotInScore(client))
		{
			continue;
		}
		ShowSyncHudText(client, s_hSlideHud, "%s", row);
		if (tick)
		{
			EmitSoundToClient(client, SND_JACKPOT_TICK);
		}
	}
}

/** "▼" over a row of names, the one under it in brackets; the winner's line at the end. */
static void Slide_Row(bool won, char[] row, int maxlen)
{
	strcopy(row, maxlen, "▼\n");
	int count = s_SlideCount;
	int first = count < 2 ? 0 : -SLIDE_SIDE;
	int last = count < 2 ? 0 : SLIDE_SIDE;
	int center = ((s_Cell % count) + count) % count;
	for (int offset = first; offset <= last; offset++)
	{
		int index = (((s_Cell + offset) % count) + count) % count;
		if (offset == 0)
		{
			Format(row, maxlen, "%s%s%s%s", row, won ? ">> " : "[ ", s_SlideNames[index], won ? " <<" : " ]");
		}
		else
		{
			Format(row, maxlen, "%s%s", row, s_SlideNames[index]);
		}
		if (offset < last)
		{
			StrCat(row, maxlen, "     ");
		}
	}
	if (won)
	{
		Format(row, maxlen, "%s\n%s wins the jackpot!", row, s_SlideNames[center]);
	}
}

static void Slide_Clear()
{
	for (int i = 0; i < s_ViewerCount; i++)
	{
		int client = GetClientOfUserId(s_Viewers[i]);
		if (client > 0 && IsClientInGame(client))
		{
			ClearSyncHud(client, s_hSlideHud);
		}
	}
}

#if defined JACKPOT_SLIDE_TEST
static Handle s_hTestHud;

/** Test builds only: everyone on the server enters, and the "server" answers after a delay. */
public Action Command_SlideTest(int args)
{
	int players = 0;
	char steamId[32];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsClientSourceTV(i))
		{
			players++;
		}
	}
	Jackpot_TestDraw(players);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsClientSourceTV(i))
		{
			FormatEx(steamId, sizeof(steamId), "bot%d", GetClientUserId(i));
			Slide_AddEntrant(i, steamId, true);
		}
	}
	if (s_hTestHud == null)
	{
		s_hTestHud = CreateHudSynchronizer();
	}
	Slide_Start(s_hTestHud);
	CreateTimer(GetCmdArgFloat(2), Timer_SlideTestResult, GetCmdArgInt(1), TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

public Action Timer_SlideTestResult(Handle timer, int userId)
{
	char name[MAX_NAME_LENGTH] = "Gone Player";
	int winner = GetClientOfUserId(userId);
	if (winner > 0)
	{
		GetClientName(winner, name, sizeof(name));
	}
	char steamId[32];
	FormatEx(steamId, sizeof(steamId), "bot%d", userId);
	Jackpot_TestWinner(userId, name);
	LogMessage("[slide] result: the server picked %s", name);
	Slide_Land(steamId, name);
	return Plugin_Stop;
}
#endif
