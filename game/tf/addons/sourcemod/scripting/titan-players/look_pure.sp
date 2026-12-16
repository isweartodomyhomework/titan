// titan-players: pure helpers of the look report (no entities, no natives of
// other plugins), tested by tests/test-titan-players.sp.

/** Same cap as LOOK_ITEMS_MAX / LOOK_MODEL_MAX in packages/game-contract. */
#define LOOK_ITEMS_MAX 8
#define LOOK_MODEL_LEN 128

/** Item attributes of a look (schema ids). */
#define LOOK_ATTRIB_EFFECT 134
#define LOOK_ATTRIB_PAINT 142
#define LOOK_ATTRIB_PAINT_BLU 261
#define LOOK_ATTRIB_STYLE 542

enum struct LookEntry
{
	int def;
	int quality;
	int effect; // 0 = none
	int paint;  // 0 = none
	int paint2; // 0 = none (or the same colour on both teams)
	int style;  // -1 = not told by an attribute
	char model[LOOK_MODEL_LEN];

	void Reset()
	{
		this.def = 0;
		this.quality = 0;
		this.effect = 0;
		this.paint = 0;
		this.paint2 = 0;
		this.style = -1;
		this.model[0] = '\0';
	}

	/** Take one item attribute; values outside the contract's range are dropped. */
	void Attribute(int id, float raw)
	{
		switch (id)
		{
			case LOOK_ATTRIB_EFFECT: this.effect = Look_Number(raw, 1, 65535, 0);
			case LOOK_ATTRIB_PAINT: this.paint = Look_Number(raw, 1, 0xFFFFFF, 0);
			case LOOK_ATTRIB_PAINT_BLU: this.paint2 = Look_Number(raw, 1, 0xFFFFFF, 0);
			case LOOK_ATTRIB_STYLE: this.style = Look_Number(raw, 0, 63, -1);
		}
	}
}

/** A whole number out of an attribute's float, `fallback` outside [min, max]. */
int Look_Number(float raw, int min, int max, int fallback)
{
	// Also false for NaN. The upper bound keeps RoundToNearest in range.
	if (!(raw >= float(min) - 0.5 && raw <= float(max) + 0.5))
	{
		return fallback;
	}
	int value = RoundToNearest(raw);
	return value < min || value > max ? fallback : value;
}

/** Class names of the contract (LOOK_CLASSES), "" for no class. */
void Look_ClassName(int tfClass, char[] out, int maxlen)
{
	static const char names[][] =
	{
		"", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer"
	};
	strcopy(out, maxlen, tfClass > 0 && tfClass < sizeof(names) ? names[tfClass] : "");
}

/**
 * "models/player/items/x.mdl" -> "player/items/x". Empty when it is not a model
 * under models/, is too long, or holds a character the contract refuses.
 */
void Look_ModelPath(const char[] path, char[] out, int maxlen)
{
	out[0] = '\0';
	int length = strlen(path);
	if (strncmp(path, "models/", 7, false) != 0 || length <= 11 || !StrEqual(path[length - 4], ".mdl", false))
	{
		return;
	}
	if (length - 11 >= maxlen)
	{
		return;
	}
	for (int i = 7; i < length - 4; i++)
	{
		char c = path[i];
		if (c == '\\')
		{
			c = '/';
		}
		if (!IsCharAlpha(c) && !IsCharNumeric(c) && c != '_' && c != '.' && c != '/' && c != '-')
		{
			out[0] = '\0';
			return;
		}
		out[i - 7] = c;
		out[i - 6] = '\0';
	}
}

/** Order by definition index, so the same items always give the same look. */
void Look_Sort(LookEntry[] entries, int count)
{
	LookEntry held;
	for (int i = 1; i < count; i++)
	{
		held = entries[i];
		int j = i - 1;
		while (j >= 0 && entries[j].def > held.def)
		{
			entries[j + 1] = entries[j];
			j--;
		}
		entries[j + 1] = held;
	}
}

static int Look_Mix(int hash, int value)
{
	for (int shift = 0; shift < 32; shift += 8)
	{
		hash = (hash ^ ((value >>> shift) & 0xFF)) * 16777619;
	}
	return hash;
}

/** FNV-1a over everything the report holds: two equal numbers are one look. */
int Look_Fingerprint(const LookEntry[] entries, int count)
{
	int hash = -2128831035; // 0x811C9DC5
	for (int i = 0; i < count; i++)
	{
		hash = Look_Mix(hash, entries[i].def);
		hash = Look_Mix(hash, entries[i].quality);
		hash = Look_Mix(hash, entries[i].effect);
		hash = Look_Mix(hash, entries[i].paint);
		hash = Look_Mix(hash, entries[i].paint2);
		hash = Look_Mix(hash, entries[i].style);
		for (int c = 0; entries[i].model[c] != '\0'; c++)
		{
			hash = (hash ^ (entries[i].model[c] & 0xFF)) * 16777619;
		}
		hash = (hash ^ 0x1F) * 16777619;
	}
	return hash;
}
