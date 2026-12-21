// UTF-8 safe text for the HUD, key hints and annotations (titantf/titan#1307).
// FormatEx, strcopy and StrCat cut at a byte count, so a short buffer can end
// in half of a character ("★" is 3 bytes, a name can be 4). The TF2 client
// turns the text into wide characters before it draws it: a broken sequence
// draws as a stray glyph. A key hint (KeyHintText) and an annotation also read
// "%name%" as a key bind: "40%" draws "< NOT BOUND >", and an odd "%" makes
// the client read past the end of the text into its own buffer, which draws a
// random glyph (the "翤" under a team contract). Titan_HintSafe fixes both.
#if defined _titan_common_utf8_included
 #endinput
#endif
#define _titan_common_utf8_included

/** Bytes of the UTF-8 character that `lead` starts (1 to 4), 0 when `lead` cannot start one. */
stock int Titan_Utf8Size(int lead)
{
	lead &= 0xFF;
	if (lead < 0x80)
	{
		return 1;
	}
	if (lead < 0xC2)
	{
		return 0; // a continuation byte, or an overlong 2-byte lead
	}
	if (lead < 0xE0)
	{
		return 2;
	}
	if (lead < 0xF0)
	{
		return 3;
	}
	if (lead < 0xF5)
	{
		return 4;
	}
	return 0;
}

/**
 * Drops every byte of `text` that is not part of a whole UTF-8 character (a
 * character cut at the end of a buffer, a stray continuation byte), in place.
 * Returns the new length.
 */
stock int Titan_Utf8Clean(char[] text)
{
	int write = 0;
	int read = 0;
	while (text[read] != '\0')
	{
		int size = Titan_Utf8Size(text[read]);
		bool whole = size > 0;
		// Stops at the NUL too: it is not a continuation byte.
		for (int k = 1; whole && k < size; k++)
		{
			whole = (text[read + k] & 0xC0) == 0x80;
		}
		if (!whole)
		{
			read++;
			continue;
		}
		for (int k = 0; k < size; k++)
		{
			text[write++] = text[read++];
		}
	}
	text[write] = '\0';
	return write;
}

/**
 * Text that a key hint or an annotation draws as written: "40%" reads
 * "40％" (the full-width percent sign, U+FF05, which the client draws as a
 * percent sign and never reads as a key bind, like titan-contracts' progress
 * line; #1283, #1307), a "%" that does not fit as "％" is dropped, so no "%"
 * is left, and only whole UTF-8 characters stay. Running it twice changes
 * nothing.
 */
stock void Titan_HintSafe(char[] text, int maxlen)
{
	// ReplaceString stops when the next replacement would not fit.
	ReplaceString(text, maxlen, "%", "％");
	int write = 0;
	for (int read = 0; text[read] != '\0'; read++)
	{
		if (text[read] != '%')
		{
			text[write++] = text[read];
		}
	}
	text[write] = '\0';
	Titan_Utf8Clean(text);
}

/** The last byte offset at or before `at` (and after `from`) that starts a whole UTF-8 character. */
stock int Titan_Utf8Back(const char[] text, int from, int at)
{
	while (at > from && (text[at] & 0xC0) == 0x80)
	{
		at--;
	}
	return at;
}

/**
 * `text` word-wrapped into `out` for the side panel: lines of at most `width`
 * bytes, broken at spaces, at most `lines` lines; a text that does not fit
 * ends in "..." on its last line. A word longer than a line is cut at a whole
 * UTF-8 character. No line break at the end.
 */
stock void Titan_Wrap(const char[] text, char[] out, int maxlen, int width, int lines)
{
	out[0] = '\0';
	int len = strlen(text);
	int start = 0;
	for (int line = 0; line < lines; line++)
	{
		while (start < len && text[start] == ' ')
		{
			start++;
		}
		if (start >= len)
		{
			return;
		}
		bool last = line == lines - 1;
		int room = width;
		if (last && len - start > width)
		{
			room = width - 3; // leaves room for "..."
		}
		int end = len;
		if (len - start > room)
		{
			end = Titan_Utf8Back(text, start, start + room);
			for (int i = start + room; i > start; i--)
			{
				if (text[i] == ' ')
				{
					end = i;
					break;
				}
			}
		}
		if (out[0] != '\0')
		{
			StrCat(out, maxlen, "\n");
		}
		int at = strlen(out);
		int bytes = end - start;
		if (at + bytes >= maxlen)
		{
			bytes = maxlen - at - 1;
		}
		for (int k = 0; k < bytes; k++)
		{
			out[at + k] = text[start + k];
		}
		out[at + bytes] = '\0';
		if (last && end < len)
		{
			TrimString(out);
			StrCat(out, maxlen, "...");
		}
		start = end;
	}
}
