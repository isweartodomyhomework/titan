// titan-mvm: what the mission menu shows for each mission of the current map:
// a readable name, the difficulty and the number of waves (#683). TF2's own
// missions have the name TF2 shows; a community mission's name and difficulty
// come from its file name (mvm_alps_int_siege_of_the_week → "Siege Of The
// Week", Intermediate). The waves are counted in the popfile itself.

enum struct MissionEntry
{
	char name[PLATFORM_MAX_PATH]; // popfile without ".pop", in its own spelling
	char label[64];
	int tier;                     // index in g_sTierNames
	int waves;                    // 0: not known
}

// Same order and names as Attack on Teufort's mission menu.
static const char g_sTiers[][] = { "norm", "int", "adv", "exp", "666" };
char g_sTierNames[][] = { "Normal", "Intermediate", "Advanced", "Expert", "666", "Other" };

#define TIER_OTHER (sizeof(g_sTiers))
#define TIER_COUNT (sizeof(g_sTierNames))

static ArrayList g_hCatalog;              // MissionEntry, of one map
static char g_sCatalogMap[PLATFORM_MAX_PATH];

void Catalog_Clear()
{
	delete g_hCatalog;
}

void Catalog_TierName(int tier, char[] out, int maxlen)
{
	strcopy(out, maxlen, g_sTierNames[tier]);
}

/** The current map's missions by difficulty, then name; null off mvm_ maps. Not yours to delete. */
ArrayList Catalog_Get()
{
	ArrayList popfiles = Mission_CurrentPopfiles();
	if (popfiles == null)
	{
		return null;
	}
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	if (g_hCatalog != null && StrEqual(map, g_sCatalogMap) && g_hCatalog.Length == popfiles.Length)
	{
		return g_hCatalog;
	}
	delete g_hCatalog;
	g_hCatalog = new ArrayList(sizeof(MissionEntry));
	strcopy(g_sCatalogMap, sizeof(g_sCatalogMap), map);
	MissionEntry entry;
	for (int i = 0; i < popfiles.Length; i++)
	{
		popfiles.GetString(i, entry.name, sizeof(entry.name));
		char tier[8];
		if (Mission_Stock(entry.name, entry.label, sizeof(entry.label), tier, sizeof(tier)))
		{
			entry.tier = Catalog_TierOf(tier);
		}
		else
		{
			Catalog_Describe(map, entry);
		}
		entry.waves = Catalog_CountWaves(entry.name);
		g_hCatalog.PushArray(entry);
	}
	g_hCatalog.SortCustom(Catalog_Compare);
	return g_hCatalog;
}

/** The entry of a popfile of the current map, in any case. */
bool Catalog_Find(const char[] popfile, MissionEntry entry)
{
	ArrayList list = Catalog_Get();
	for (int i = 0; list != null && i < list.Length; i++)
	{
		list.GetArray(i, entry);
		if (StrEqual(entry.name, popfile, false))
		{
			return true;
		}
	}
	return false;
}

/** The name to show for a popfile: its label, else the file name. */
void Catalog_Label(const char[] popfile, char[] out, int maxlen)
{
	MissionEntry entry;
	strcopy(out, maxlen, Catalog_Find(popfile, entry) ? entry.label : popfile);
}

int Catalog_Compare(int a, int b, Handle array, Handle data)
{
	ArrayList list = view_as<ArrayList>(array);
	MissionEntry first, second;
	list.GetArray(a, first);
	list.GetArray(b, second);
	return first.tier != second.tier ? first.tier - second.tier : strcmp(first.label, second.label, false);
}

/** Index of a difficulty word ("adv", "advanced2", "2int"), TIER_OTHER for any other word. */
int Catalog_TierOf(const char[] word)
{
	char text[32];
	int start, len;
	while (IsCharNumeric(word[start]))
	{
		start++;
	}
	strcopy(text, sizeof(text), word[start]);
	for (len = strlen(text); len > 0 && IsCharNumeric(text[len - 1]); len--)
	{
		text[len - 1] = '\0';
	}
	if (len == 0)
	{
		return StrEqual(word, "666") ? 4 : TIER_OTHER;
	}
	if (StrEqual(text, "nor", false) || StrEqual(text, "norm", false) || StrEqual(text, "normal", false) || StrEqual(text, "easy", false)) return 0;
	if (StrEqual(text, "int", false) || StrEqual(text, "intermediate", false)) return 1;
	if (StrEqual(text, "adv", false) || StrEqual(text, "advanced", false)) return 2;
	if (StrEqual(text, "exp", false) || StrEqual(text, "expert", false)) return 3;
	return TIER_OTHER;
}

/** Name and difficulty of a community mission, from what its file name has after the map's name. */
void Catalog_Describe(const char[] map, MissionEntry entry)
{
	int skip = StrContains(entry.name, map, false) == 0 ? strlen(map) : strlen("mvm_");
	while (entry.name[skip] == '_')
	{
		skip++;
	}
	entry.tier = TIER_OTHER;
	if (entry.name[skip] == '\0')
	{
		strcopy(entry.label, sizeof(entry.label), "Default mission");
		return;
	}
	char words[16][32];
	int count = ExplodeString(entry.name[skip], "_", words, sizeof(words), sizeof(words[]));
	int tierWord = -1;
	for (int i = 0; i < count && tierWord == -1; i++)
	{
		int tier = Catalog_TierOf(words[i]);
		// "666" is a difficulty only in front: adv_666_hell_overdrive is Advanced.
		if (tier != TIER_OTHER && (tier != 4 || i == 0))
		{
			entry.tier = tier;
			tierWord = i;
		}
	}
	entry.label[0] = '\0';
	for (int i = tierWord == 0 && count > 1 ? 1 : 0; i < count; i++)
	{
		if (words[i][0] == '\0')
		{
			continue;
		}
		words[i][0] = CharToUpper(words[i][0]);
		// "advanced2" → "Advanced 2"
		int digits = strlen(words[i]);
		while (digits > 0 && IsCharNumeric(words[i][digits - 1]))
		{
			digits--;
		}
		char number[16];
		strcopy(number, sizeof(number), words[i][digits]);
		if (i == tierWord && digits > 0)
		{
			strcopy(words[i], sizeof(words[]), g_sTierNames[entry.tier]);
			digits = strlen(words[i]);
		}
		words[i][digits] = '\0';
		Format(entry.label, sizeof(entry.label), "%s%s%s%s%s", entry.label, entry.label[0] == '\0' ? "" : " ",
			words[i], digits > 0 && number[0] != '\0' ? " " : "", number);
	}
}

/** The "Wave" blocks right below the popfile's root block; 0 when it cannot be read. */
int Catalog_CountWaves(const char[] popfile)
{
	char path[PLATFORM_MAX_PATH];
	Format(path, sizeof(path), "%s%s.pop", POPULATION_PATH, popfile);
	File file = OpenFile(path, "r", true);
	if (file == null)
	{
		return 0;
	}
	int depth, waves;
	char line[1024], word[8];
	while (file.ReadLine(line, sizeof(line)))
	{
		int len;
		bool quoted;
		for (int i = 0; line[i] != '\0'; i++)
		{
			int c = line[i];
			if (c == '"')
			{
				quoted = !quoted;
				if (quoted)
				{
					len = 0;
					word[0] = '\0';
				}
			}
			else if (quoted)
			{
				Catalog_Push(word, len, c);
			}
			else if (c == '/' && line[i + 1] == '/')
			{
				break;
			}
			else if (c == '{')
			{
				waves += depth == 1 && StrEqual(word, "wave", false) ? 1 : 0;
				word[0] = '\0';
				depth++;
			}
			else if (c == '}')
			{
				word[0] = '\0';
				depth--;
			}
			else if (c <= ' ')
			{
				len = 0;
			}
			else
			{
				Catalog_Push(word, len, c);
			}
		}
	}
	delete file;
	return waves;
}

/** Adds a character to the word being read; too long a word is never "wave". */
static void Catalog_Push(char word[8], int &len, int c)
{
	if (len < sizeof(word) - 1)
	{
		word[len++] = c;
		word[len] = '\0';
	}
}
