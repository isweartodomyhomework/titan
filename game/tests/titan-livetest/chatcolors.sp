// titan-livetest: chat colour suite (#747), included by titan-livetest.sp.
//
//   sm_titantest_chatcolors  Titan_TidyChatLine (include/titan/common/chat.inc)
//                            on mention lines built the way titan-chat builds
//                            them: with and without chat paint, a one-colour
//                            and a gradient name, a name with a back tag, the
//                            mention at the start, middle and end; plus cuts at
//                            the SayText2 size and at UTF-8 characters.
//
// ChatTest_Show reads a line the way the TF2 client does
// (CBaseHudChatLine::InsertAndColorizeText, Source SDK 2013): a "\x07RRGGBB"
// or "\x08RRGGBBAA" code only counts when text follows it; at the end of the
// line the client stops reading codes and draws the code's hex digits.

#include <titan/common/chatsplit>

#define CHATTEST_MAX 512
#define CHATTEST_RANGES 128
#define CHATTEST_DEFAULT -1

#define CHATTEST_WHITE "\x07FFFFFF"
#define CHATTEST_PAINT "FF8800"

static int ChatTest_Hex(const char[] text)
{
	char hex[8];
	strcopy(hex, 7, text);
	int value;
	StringToIntEx(hex, value, 16);
	return value;
}

/**
 * The text the client draws for `line`, and in `colorOf` the colour of each
 * drawn byte (0xRRGGBB, CHATTEST_DEFAULT for \x01..\x06). Returns its length.
 */
static int ChatTest_Show(const char[] line, char[] shown, int maxlen, int[] colorOf)
{
	int len = strlen(line);
	int starts[CHATTEST_RANGES], ends[CHATTEST_RANGES], colors[CHATTEST_RANGES];
	int n = 0;
	if (len > 0 && line[0] >= 1 && line[0] <= 8)
	{
		int i = 0;
		while (i < len && n < CHATTEST_RANGES)
		{
			int c = line[i];
			if (c == 1 || (c >= 3 && c <= 6))
			{
				if (n > 0)
				{
					ends[n - 1] = i;
				}
				starts[n] = i + 1;
				ends[n] = len;
				colors[n++] = CHATTEST_DEFAULT;
				i++;
			}
			else if (c == 7 || c == 8)
			{
				int start = i + (c == 7 ? 7 : 9);
				if (len <= start)
				{
					break;
				}
				if (n > 0)
				{
					ends[n - 1] = i;
				}
				starts[n] = start;
				ends[n] = len;
				colors[n++] = ChatTest_Hex(line[i + 1]);
				i = start;
			}
			else
			{
				i++;
			}
		}
	}
	if (n == 0)
	{
		starts[0] = 0;
		ends[0] = len;
		colors[0] = CHATTEST_DEFAULT;
		n = 1;
	}
	int w = 0;
	for (int r = 0; r < n; r++)
	{
		for (int k = starts[r]; k < ends[r] && w < maxlen - 1; k++)
		{
			// A control byte draws nothing; the hex digits after one do.
			if (line[k] >= 1 && line[k] <= 8)
			{
				continue;
			}
			shown[w] = line[k];
			colorOf[w++] = colors[r];
		}
	}
	shown[w] = '\0';
	return w;
}

/** A mention line as titan-chat builds it (say.sp Say_Broadcast, mentions.sp Mentions_Apply). */
static void ChatTest_MentionLine(const char[] name, bool paint, const char[] before, const char[] after, char[] line, int maxlen)
{
	char reset[16];
	if (paint)
	{
		FormatEx(reset, sizeof(reset), "\x07%s", CHATTEST_PAINT);
	}
	else
	{
		strcopy(reset, sizeof(reset), CHATTEST_WHITE);
	}
	FormatEx(line, maxlen, "\x01\x0799CCFFSender\x07FFFFFF : %s%s%s%s%s", reset, before, name, reset, after);
}

static void ChatTest_Mentions()
{
	char names[3][96] = {
		"\x07AA3300Jun\x07FFFFFF",
		"\x07FF0000J\x0700FF00u\x070000FFn\x07FFFFFF",
		"\x07AA3300Jun\x07FFFFFF \x07336699is AFK\x07FFFFFF"
	};
	char shownNames[3][16] = { "Jun", "Jun", "Jun is AFK" };
	char kinds[3][16] = { "one colour", "gradient", "back tag" };
	char befores[3][16] = { "", "hi ", "hi " };
	char afters[3][16] = { " hello", " hello", "" };
	char places[3][8] = { "start", "middle", "end" };
	char line[CHATTEST_MAX], tidy[CHATTEST_MAX], shown[CHATTEST_MAX], want[CHATTEST_MAX];
	int colorOf[CHATTEST_MAX];
	for (int n = 0; n < 3; n++)
	{
		for (int p = 0; p < 3; p++)
		{
			for (int paint = 0; paint <= 1; paint++)
			{
				ChatTest_MentionLine(names[n], paint == 1, befores[p], afters[p], line, sizeof(line));
				FormatEx(want, sizeof(want), "Sender : %s%s%s", befores[p], shownNames[n], afters[p]);
				strcopy(tidy, sizeof(tidy), line);
				Titan_TidyChatLine(tidy);
				int len = ChatTest_Show(tidy, shown, sizeof(shown), colorOf);
				TitanTest_Check(StrEqual(shown, want), "%s name, mention at the %s, %s: the line reads \"%s\"",
					kinds[n], places[p], paint ? "chat paint" : "no paint", want);
				if (afters[p][0] != '\0')
				{
					int at = len - strlen(afters[p]);
					int expect = paint ? 0xFF8800 : 0xFFFFFF;
					TitanTest_Check(at >= 0 && colorOf[at] == expect, "%s name, mention at the %s, %s: the text after it is %06X again",
						kinds[n], places[p], paint ? "chat paint" : "no paint", expect);
				}
				else
				{
					// The bug: untidied, the reset code ends the line and shows as hex.
					ChatTest_Show(line, shown, sizeof(shown), colorOf);
					TitanTest_Check(StrContains(shown, paint ? CHATTEST_PAINT : "FFFFFF") != -1,
						"%s name, mention at the end, %s: the client shows the hex of an untidied end code", kinds[n], paint ? "chat paint" : "no paint");
				}
			}
		}
	}
}

static void ChatTest_Cuts()
{
	char line[CHATTEST_MAX];
	// A plain line longer than one SayText2.
	line[0] = '\x01';
	for (int i = 1; i < 400; i++)
	{
		line[i] = 'a';
	}
	line[400] = '\0';
	int len = Titan_TidyChatLine(line);
	TitanTest_Check(len == TITAN_CHAT_LINE_BYTES - 1 && strlen(line) == len, "a long line is cut to %d bytes (got %d)", TITAN_CHAT_LINE_BYTES - 1, len);

	// A cut inside a colour code drops the code and what had no text after it.
	strcopy(line, sizeof(line), "\x01");
	for (int i = 1; i < 248; i++)
	{
		StrCat(line, sizeof(line), "b");
	}
	StrCat(line, sizeof(line), "\x07AABBCCtail");
	len = Titan_TidyChatLine(line);
	TitanTest_Check(len == 248 && line[len - 1] == 'b', "a cut inside a colour code ends at the text before it (got %d)", len);

	// A cut inside a UTF-8 character keeps whole characters only.
	strcopy(line, sizeof(line), "\x01");
	for (int i = 0; i < 200; i++)
	{
		StrCat(line, sizeof(line), "é");
	}
	len = Titan_TidyChatLine(line);
	TitanTest_Check(len <= TITAN_CHAT_LINE_BYTES - 1 && (len - 1) % 2 == 0 && (line[len - 1] & 0xC0) == 0x80,
		"a cut inside a UTF-8 character keeps whole characters (got %d bytes)", len);

	// Codes at the end go, also an alpha code, several codes and a code cut short.
	strcopy(line, sizeof(line), "\x01hi\x07FFFFFF\x0800000080\x07AB");
	len = Titan_TidyChatLine(line);
	TitanTest_Check(StrEqual(line, "\x01hi"), "colour codes at the end of a line go (got %d bytes)", len);

	// A code followed by text stays; the spoiler code does too.
	strcopy(line, sizeof(line), "\x01*Spoiler* \x0800000080secret");
	len = Titan_TidyChatLine(line);
	TitanTest_Check(StrEqual(line, "\x01*Spoiler* \x0800000080secret"), "a colour code with text after it stays (got %d bytes)", len);

	// The leading \x01 of an empty line goes as well.
	strcopy(line, sizeof(line), "\x01\x07FFFFFF");
	len = Titan_TidyChatLine(line);
	TitanTest_Check(len == 0, "a line of codes only becomes empty (got %d bytes)", len);
}

/** `text` without colour codes and spaces: what a reader sees, whatever the line breaks. */
static void ChatTest_Visible(const char[] text, char[] out, int maxlen)
{
	int w = 0;
	int i = 0;
	while (text[i] != '\0' && w < maxlen - 1)
	{
		int code = Titan_ChatCodeBytes(text, i);
		if (code > 0)
		{
			i += code;
			continue;
		}
		if (text[i] != ' ')
		{
			out[w++] = text[i];
		}
		i++;
	}
	out[w] = '\0';
}

/** Whether `part` ends on a whole UTF-8 character. */
static bool ChatTest_WholeEnd(const char[] part)
{
	int len = strlen(part);
	int start = len - 1;
	while (start > 0 && (part[start] & 0xC0) == 0x80)
	{
		start--;
	}
	int lead = part[start] & 0xFF;
	int need = lead < 0x80 ? 1 : (lead < 0xE0 ? 2 : (lead < 0xF0 ? 3 : 4));
	return len - start == need;
}

/** Titan_NextChatPart (include/titan/common/chatsplit.inc, #105). */
static void ChatTest_Splits()
{
	char line[CHATTEST_MAX], part[TITAN_CHAT_LINE_BYTES], joined[CHATTEST_MAX * 2];
	char want[CHATTEST_MAX], got[CHATTEST_MAX * 2];

	// A short line is sent as it is, in one part.
	strcopy(line, sizeof(line), "\x01\x07FF0000Name\x01 : \x07FFFFFFhello there");
	int pos = 0;
	int len = Titan_NextChatPart(line, pos, part, sizeof(part));
	TitanTest_Check(StrEqual(part, line) && pos == strlen(line) && len == strlen(line), "a short line is one part, unchanged");
	TitanTest_Check(Titan_NextChatPart(line, pos, part, sizeof(part)) == 0, "a short line has no second part");

	// A gradient name and a long painted message with words and two-byte characters.
	strcopy(line, sizeof(line), "\x01*DEAD* ");
	for (int i = 0; i < 12; i++)
	{
		Format(line, sizeof(line), "%s\x07%02X40C0%c", line, i * 20, 'A' + i);
	}
	StrCat(line, sizeof(line), "\x01 : \x07" ... CHATTEST_PAINT);
	for (int i = 0; i < 45; i++)
	{
		StrCat(line, sizeof(line), i % 3 == 0 ? "héllo " : "words ");
	}
	StrCat(line, sizeof(line), "end");
	ChatTest_Visible(line, want, sizeof(want));

	pos = 0;
	joined[0] = '\0';
	int parts = 0;
	bool fits = true, whole = true, painted = true;
	for (int guard = 0; guard < 8; guard++)
	{
		int start = pos;
		len = Titan_NextChatPart(line, pos, part, sizeof(part));
		if (pos <= start)
		{
			break;
		}
		if (len == 0)
		{
			continue;
		}
		parts++;
		fits = fits && len <= TITAN_CHAT_LINE_BYTES - 1 && strlen(part) == len;
		whole = whole && ChatTest_WholeEnd(part);
		if (parts > 1)
		{
			painted = painted && strncmp(part, "\x01\x07" ... CHATTEST_PAINT, 8) == 0;
		}
		StrCat(joined, sizeof(joined), part);
	}
	ChatTest_Visible(joined, got, sizeof(got));
	TitanTest_Check(strlen(line) > TITAN_CHAT_LINE_BYTES && parts >= 2, "a %d-byte line goes out in %d parts", strlen(line), parts);
	TitanTest_Check(fits, "every part fits one SayText2 (%d bytes)", TITAN_CHAT_LINE_BYTES - 1);
	TitanTest_Check(whole, "no part ends inside a UTF-8 character");
	TitanTest_Check(painted, "a continued part starts in the chat paint the line had there");
	TitanTest_Check(StrEqual(got, want), "no text is lost or doubled over the parts");
}

public Action Command_ChatColors(int args)
{
	TitanTest_Begin("chatcolors");
	ChatTest_Mentions();
	ChatTest_Cuts();
	ChatTest_Splits();
	TitanTest_End();
	return Plugin_Handled;
}
