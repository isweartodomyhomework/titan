// titan-chat: the two name tags around a player's name. Loadout slot `nametag`
// (3) prints before the name, `nametagpost` (60) after it: the slot decides the
// side. Same rule as @hype/contracts/name-tags (`tagFromItem`, `fitName`): a
// tag is shown whole or not at all, and the name is never cut for a tag. The
// size rules are in nametags-pure.sp.

/** The first "#RRGGBB" code in an item name (without "#"), or "". */
static void NameTags_InlineHex(const char[] name, char[] out, int maxlen)
{
	out[0] = '\0';
	int len = strlen(name);
	char code[8];
	for (int i = 0; i + 6 < len; i++)
	{
		if (name[i] != '#')
		{
			continue;
		}
		strcopy(code, 7, name[i + 1]);
		if (Titan_IsValidHex(code))
		{
			strcopy(out, maxlen, code);
			return;
		}
	}
}

/**
 * The words, colour and item ref of the tag in loadout slot `key`. The words
 * are the item name without "Limited Name Tag: ", "Name Tag: " and "*", with
 * its "#RRGGBB" codes as colour switches (NameTags_ColorCodes); the colour is
 * the item's `function`, else the first colour code of its name, else "".
 * `plain` gets the words without the codes (#1139). False when the slot shows
 * no tag.
 */
static bool NameTags_Read(int client, const char[] key, char[] text, int textLen, char[] plain, int plainLen, char[] color, int colorLen, char[] ref, int refLen)
{
	text[0] = '\0';
	plain[0] = '\0';
	color[0] = '\0';
	ref[0] = '\0';
	char path[64], tag[NAME_TAG_MAX], words[NAME_TAG_MAX], raw[32], fn[32];
	Format(path, sizeof(path), "loadout.slots.%s.name", key);
	if (!TitanAPI_GetString(client, path, tag, sizeof(tag)) || tag[0] == '\0' || StrEqual(tag, "None"))
	{
		return false;
	}
	Format(path, sizeof(path), "loadout.slots.%s.function", key);
	if (!TitanAPI_GetString(client, path, raw, sizeof(raw)))
	{
		raw[0] = '\0';
	}
	TrimString(raw);
	if (raw[0] == '#')
	{
		strcopy(fn, sizeof(fn), raw[1]);
	}
	else
	{
		strcopy(fn, sizeof(fn), raw);
	}
	if (strlen(fn) != 6 || !Titan_IsValidHex(fn))
	{
		NameTags_InlineHex(tag, fn, sizeof(fn));
	}
	ReplaceString(tag, sizeof(tag), "Limited Name Tag: ", "");
	ReplaceString(tag, sizeof(tag), "Name Tag: ", "");
	ReplaceString(tag, sizeof(tag), "*", "");
	ReplaceString(tag, sizeof(tag), "''", "'");
	Chat_StripColorBytes(tag);
	strcopy(words, sizeof(words), tag);
	NameTags_StripCodes(words);
	TrimString(words);
	NameTags_ColorCodes(tag);
	TrimString(tag);
	if (tag[0] == '\0' || words[0] == '\0')
	{
		return false;
	}
	strcopy(text, textLen, tag);
	strcopy(plain, plainLen, words);
	strcopy(color, colorLen, fn);
	Format(path, sizeof(path), "loadout.slots.%s.itemRef", key);
	TitanAPI_GetString(client, path, ref, refLen);
	return true;
}

/** Both tags of the player's current preset into the cache entry `c`. */
void NameTags_Load(int client, ChatCache c)
{
	char frontRef[48], backRef[48];
	NameTags_Read(client, "nametag", c.frontTag, sizeof(c.frontTag), c.frontTagPlain, sizeof(c.frontTagPlain), c.frontTagColor,
		sizeof(c.frontTagColor), frontRef, sizeof(frontRef));
	NameTags_Read(client, "nametagpost", c.backTag, sizeof(c.backTag), c.backTagPlain, sizeof(c.backTagPlain), c.backTagColor,
		sizeof(c.backTagColor), backRef, sizeof(backRef));
	// One item is never shown on both sides. The server never equips it twice,
	// but a "random" slot may have rolled the tag the other slot holds: the
	// rolled side gives way (the site does the same, services/inventory/name-tags.ts).
	if (frontRef[0] != '\0' && StrEqual(frontRef, backRef))
	{
		bool frontRandom;
		if (TitanAPI_GetBool(client, "loadout.slots.nametag.random", frontRandom) && frontRandom)
		{
			c.frontTag[0] = '\0';
			c.frontTagPlain[0] = '\0';
			c.frontTagColor[0] = '\0';
		}
		else
		{
			c.backTag[0] = '\0';
			c.backTagPlain[0] = '\0';
			c.backTagColor[0] = '\0';
		}
	}
}

/**
 * The tags as Format_Name prints them: `front` is "<tag> " and `back` is
 * " <tag>" (then white again), each in the tag's colour; "" when left out.
 */
void NameTags_Format(int client, char[] front, int frontLen, char[] back, int backLen)
{
	front[0] = '\0';
	back[0] = '\0';
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	int nameSize = strlen(name);
	bool showFront, showBack;
	NameTags_FitSizes(nameSize, strlen(g_Cache[client].frontTagPlain), strlen(g_Cache[client].backTagPlain), showFront, showBack);
	bool coded = NameTags_KeepCodes(nameSize, showFront ? strlen(g_Cache[client].frontTag) : 0,
		showBack ? strlen(g_Cache[client].backTag) : 0);
	char words[NAME_TAG_MAX];
	if (showFront)
	{
		if (coded)
		{
			strcopy(words, sizeof(words), g_Cache[client].frontTag);
		}
		else
		{
			strcopy(words, sizeof(words), g_Cache[client].frontTagPlain);
		}
		Format(front, frontLen, "\x07%s%s ", g_Cache[client].frontTagColor[0] != '\0' ? g_Cache[client].frontTagColor : "FFFFFF",
			words);
	}
	if (showBack)
	{
		if (coded)
		{
			strcopy(words, sizeof(words), g_Cache[client].backTag);
		}
		else
		{
			strcopy(words, sizeof(words), g_Cache[client].backTagPlain);
		}
		Format(back, backLen, " \x07%s%s%s", g_Cache[client].backTagColor[0] != '\0' ? g_Cache[client].backTagColor : "FFFFFF",
			words, C_WHITE);
	}
}
