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
 * "40 percent" (#1283), a "%" that does not fit as " percent" is dropped, so
 * no "%" is left, and only whole UTF-8 characters stay.
 */
stock void Titan_HintSafe(char[] text, int maxlen)
{
	// ReplaceString stops when the next replacement would not fit.
	ReplaceString(text, maxlen, "%", " percent");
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
