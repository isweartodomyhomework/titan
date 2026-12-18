// Shared display formatting (currencies). FROZEN for domains (§10.1.1).
#if defined _titan_common_format_included
 #endinput
#endif
#define _titan_common_format_included

#include <titan/common/number>

/** Credits are stored in integer cents: 125050 → "$1,250.50". */
stock void Titan_FormatCredits(int cents, char[] out, int maxlen)
{
	char whole[24];
	int abs = cents < 0 ? -cents : cents;
	Titan_FormatNumber(abs / 100, whole, sizeof(whole));
	Format(out, maxlen, "%s$%s.%02d", cents < 0 ? "-" : "", whole, abs % 100);
}

/**
 * Wallet balance from the snapshot's decimal cents text, any length (#816):
 * "123456789012" → "$1,234,567,890.12". The text never passes through a 32-bit cell, so a
 * large balance cannot wrap. A wallet never shows a minus: missing, negative or non-digit
 * text shows "$0.00" (the server refuses any charge that would take a wallet below zero).
 */
stock void Titan_FormatBalance(const char[] cents, char[] out, int maxlen)
{
	int start = 0;
	while (cents[start] == ' ')
	{
		start++;
	}
	if (cents[start] == '+')
	{
		start++;
	}
	while (cents[start] == '0' && cents[start + 1] != '\0')
	{
		start++;
	}
	char digits[40];
	int len = 0;
	for (int i = start; cents[i] != '\0'; i++)
	{
		if (cents[i] < '0' || cents[i] > '9' || len >= 30)
		{
			len = 0;
			break;
		}
		digits[len++] = cents[i];
	}
	digits[len] = '\0';
	if (len == 0)
	{
		strcopy(out, maxlen, "$0.00");
		return;
	}
	// Left-pad to at least "0.05" shape: three digits.
	char padded[40];
	int pad = len < 3 ? 3 - len : 0;
	for (int i = 0; i < pad; i++)
	{
		padded[i] = '0';
	}
	strcopy(padded[pad], sizeof(padded) - pad, digits);
	len += pad;
	int wholeLen = len - 2;
	int pos = 0;
	if (pos < maxlen - 1)
	{
		out[pos++] = '$';
	}
	for (int i = 0; i < wholeLen && pos < maxlen - 1; i++)
	{
		if (i > 0 && (wholeLen - i) % 3 == 0 && pos < maxlen - 1)
		{
			out[pos++] = ',';
		}
		if (pos < maxlen - 1)
		{
			out[pos++] = padded[i];
		}
	}
	if (pos < maxlen - 1)
	{
		out[pos++] = '.';
	}
	for (int i = wholeLen; i < len && pos < maxlen - 1; i++)
	{
		out[pos++] = padded[i];
	}
	out[pos] = '\0';
}

/** Whole dollars from decimal cents text, clamped to a cell: "123456789012" → 1234567890. */
stock int Titan_BalanceDollars(const char[] cents)
{
	int len = strlen(cents);
	if (len <= 2 || cents[0] == '-')
	{
		return 0;
	}
	char whole[40];
	strcopy(whole, sizeof(whole), cents);
	whole[len - 2 < sizeof(whole) - 1 ? len - 2 : sizeof(whole) - 1] = '\0';
	int value = Titan_StringToIntClamped(whole);
	return value < 0 ? 0 : value;
}

/** Gems / lucky coins / tokens: plain grouped integers. */
stock void Titan_FormatAmount(int amount, char[] out, int maxlen)
{
	Titan_FormatNumber(amount, out, maxlen);
}
