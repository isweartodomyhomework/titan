// titan-api: player settings. Each change is visible at once in the flat
// snapshot (`settings.<key>`) and coalesced into one player.settings.set per
// counter flush (or at disconnect).

/** The flat `settings.<key>` value for reads, and a flush scheduled for the patch. */
static void Players_SetFlatSetting(int client, const char[] key, const char[] value)
{
	char path[PATH_LEN];
	Format(path, sizeof(path), "settings.%s", key);
	g_Flat[client].SetString(path, value);
	if (g_iNextCounterFlush[client] == 0)
	{
		g_iNextCounterFlush[client] = TitanAPI_NowInternal() + g_iCounterFlushSec;
	}
}

void Players_SetSettingInt(int client, const char[] key, int value)
{
	if (g_SettingsPatch[client] == null)
	{
		return;
	}
	char str[16];
	IntToString(value, str, sizeof(str));
	g_SettingsPatch[client].SetInt(key, value);
	Players_SetFlatSetting(client, key, str);
}

void Players_SetSettingString(int client, const char[] key, const char[] value)
{
	if (g_SettingsPatch[client] == null)
	{
		return;
	}
	g_SettingsPatch[client].SetString(key, value);
	Players_SetFlatSetting(client, key, value);
}

/**
 * A snapshot brought the `settings` section: keep the changes that were not
 * sent yet, or a website edit of one setting would undo them until the flush.
 */
void Players_KeepUnsentSettings(int client)
{
	if (g_SettingsPatch[client] == null)
	{
		return;
	}
	char key[PATH_LEN], path[PATH_LEN], value[VALUE_LEN];
	JSONObjectKeys keys = g_SettingsPatch[client].Keys();
	while (keys.ReadKey(key, sizeof(key)))
	{
		if (!g_SettingsPatch[client].GetString(key, value, sizeof(value)))
		{
			IntToString(g_SettingsPatch[client].GetInt(key), value, sizeof(value));
		}
		Format(path, sizeof(path), "settings.%s", key);
		g_Flat[client].SetString(path, value);
	}
	delete keys;
}

/** Coalesced player.settings.set with every key changed since the last flush. */
void Players_FlushSettings(int client)
{
	if (g_SettingsPatch[client] == null || g_SettingsPatch[client].Size == 0 || !Players_HasSession(client))
	{
		return;
	}
	JSONObject payload = new JSONObject();
	payload.Set("patch", g_SettingsPatch[client]);
	char unused[4];
	Outbox_Emit(client, "player.settings.set", payload, TitanEmit_Default, unused, 0);
	delete payload;
	delete g_SettingsPatch[client];
	g_SettingsPatch[client] = new JSONObject();
}
