// A shimmer drawn letter by letter (#1321): a point_worldtext has one colour,
// so text whose letters each take their own colour along a gradient (like the
// New Year "rainbow" text) is one point_worldtext per letter. Pure: no game
// state.
//
// Every letter entity sits on the same origin with the same orientation as
// the whole word would, and shows its letter at the exact spot the letter has
// in the whole word. The game centres a face-the-viewer text on its origin
// (orientations 1 and 2) and moves along by each character's advance plus
// the entity's textspacingX (c_point_worldtext.cpp, Source SDK 2013). So a
// letter entity is spaces, the letter, spaces, with a spacing that puts the
// letter's pen exactly where it is in the word, and as wide as the word, so
// its render bounds are the word's and it is never culled early.
//
// The advances are the "TF2 Build" font's (point_worldtext fonts 0, 1, 12),
// the only font this layout is for.
#if defined _titan_common_shimmer_letters_included
 #endinput
#endif
#define _titan_common_shimmer_letters_included

#include <titan/common/shimmer>

#define TITAN_LETTERS_MAX       24    // longest text drawn letter by letter
#define TITAN_LETTERS_PAD_MAX   24    // most spaces on one side of a letter
#define TITAN_SHIMMER_SPREAD    3.5   // seconds of the loop the whole word spans (half of it: 3.5 of the 7 stops)

// Advance of each printable ASCII character, ' ' (32) to '~' (126), in "TF2
// Build" font units (64 per textsize): characters_TF2_Build in the game's
// c_point_worldtext.cpp.
static const int g_iBuildAdvance[95] =
{
	25, 16, 15, 42, 25, 36, 39, 10, 25, 25, 25, 27, 12, 23, 14, 27,    //   ! " # $ % & ' ( ) * + , - . /
	43, 25, 37, 37, 41, 34, 30, 36, 36, 32, 14, 13, 30, 29, 30, 38,    // 0 - 9 : ; < = > ?
	44, 45, 38, 42, 46, 39, 39, 43, 48, 18, 30, 37, 32, 49, 42, 50,    // @ A - O
	38, 50, 38, 38, 43, 48, 49, 61, 46, 47, 38, 16, 27, 16, 34, 35,    // P - Z [ \ ] ^ _
	10, 45, 38, 42, 46, 39, 39, 43, 48, 21, 30, 37, 30, 49, 42, 50,    // ` a - o
	38, 50, 38, 38, 43, 48, 49, 61, 46, 47, 38, 18, 16, 18, 34         // p - z { | } ~
};

/** Advance of character `c` in TF2 Build font units, -1 when it is not printable ASCII. */
stock int Titan_BuildAdvance(int c)
{
	if (c < 32 || c > 126)
	{
		return -1;
	}
	return g_iBuildAdvance[c - 32];
}

/** Width of `text` in TF2 Build font units, -1 when a character is not printable ASCII. */
stock int Titan_BuildWidth(const char[] text)
{
	int width = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		int advance = Titan_BuildAdvance(text[i]);
		if (advance < 0)
		{
			return -1;
		}
		width += advance;
	}
	return width;
}

/**
 * Where the game starts drawing character `index` of `message` with
 * textspacingX `spacing`, centred on the origin (orientations 1 and 2), in
 * font units from the origin along the text. The game's own sum, for tests.
 */
stock float Titan_BuildPen(const char[] message, float spacing, int index)
{
	float width = 0.0, pen = 0.0;
	for (int i = 0; message[i] != '\0'; i++)
	{
		float step = float(Titan_BuildAdvance(message[i])) + spacing;
		if (i < index)
		{
			pen += step;
		}
		width += step;
	}
	return pen - width * 0.5;
}

/**
 * Letter `index` of `text` as its own text: `message` (spaces, the letter,
 * spaces) and `spacing` (textspacingX) draw it exactly where it sits in the
 * whole word, on the same origin; `centre` is the letter's middle across the
 * word, 0 (left edge) to 1 (right edge). False for a space (nothing to draw),
 * a character outside printable ASCII anywhere in `text`, or no fit.
 */
stock bool Titan_LetterLayout(const char[] text, int index, char[] message, int maxlen, float &spacing, float &centre)
{
	int width = Titan_BuildWidth(text);
	if (width <= 0 || index < 0 || index >= strlen(text) || text[index] == ' ')
	{
		return false;
	}
	int before = 0;
	for (int i = 0; i < index; i++)
	{
		before += Titan_BuildAdvance(text[i]);
	}
	int advance = Titan_BuildAdvance(text[index]);
	int space = Titan_BuildAdvance(' ');
	// The letter's pen in the word: `before` past the word's left edge.
	float pen = float(before) - float(width) * 0.5;
	// With `lead` spaces before and `trail` after (d = lead - trail), the pen
	// lands on `pen` when (d - 1) * spacing = 2 pen + advance - d * space; pick
	// the d that needs the least spacing, with spaces still moving forward.
	bool found = false;
	int best;
	float bestSpacing;
	for (int d = -TITAN_LETTERS_PAD_MAX; d <= TITAN_LETTERS_PAD_MAX; d++)
	{
		if (d == 1)
		{
			continue;
		}
		float s = (2.0 * pen + float(advance) - float(d * space)) / float(d - 1);
		if (float(space) + s > 0.0 && (!found || FloatAbs(s) < FloatAbs(bestSpacing)))
		{
			found = true;
			best = d;
			bestSpacing = s;
		}
	}
	if (!found)
	{
		return false;
	}
	// A space on each side keeps the pen and widens the text: as wide as the word.
	float step = float(space) + bestSpacing;
	int lead = best > 0 ? best : 0;
	int trail = best < 0 ? -best : 0;
	while (float(lead + trail) * step + float(advance) + bestSpacing < float(width) && lead < TITAN_LETTERS_PAD_MAX * 2)
	{
		lead++;
		trail++;
	}
	if (lead + trail + 2 > maxlen)
	{
		return false;
	}
	int n = 0;
	for (int i = 0; i < lead; i++)
	{
		message[n++] = ' ';
	}
	message[n++] = text[index];
	for (int i = 0; i < trail; i++)
	{
		message[n++] = ' ';
	}
	message[n] = '\0';
	spacing = bestSpacing;
	centre = (float(before) + float(advance) * 0.5) / float(width);
	return true;
}

/**
 * The colour of a letter at `centre` (0 left .. 1 right) of a word shimmering
 * in colour set `set` at `time`: the right edge shows what the left edge
 * showed TITAN_SHIMMER_SPREAD seconds ago, so the gradient moves left to right.
 */
stock void Titan_ShimmerLetterColor(int set, float time, float centre, int rgb[3])
{
	Titan_ShimmerColor(set, time - centre * TITAN_SHIMMER_SPREAD, rgb);
}
