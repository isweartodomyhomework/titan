// titan-admin: staff action log (legacy titan/event.sp OnLogAction →
// `INSERT INTO serverlogs`). Every LogAction by an in-game player becomes
// `admin.log {kind: action}` (official servers); the website stores it as an
// admin ServerLog (status optional) with this server's name as hostname. IP
// addresses are taken out first (ipbans.sp).

public Action OnLogAction(Handle source, Identity ident, int client, int target, const char[] message)
{
	if (!Admin_IsHuman(client) || !Admin_CanEmit() || message[0] == '\0')
	{
		return Plugin_Continue;
	}
	char name[MAX_NAME_LENGTH], targetSteamId[32], text[1024];
	strcopy(text, sizeof(text), message);
	IpBans_Redact(text, sizeof(text));
	GetClientName(client, name, sizeof(name));
	JSONObject payload = new JSONObject();
	payload.SetString("kind", "action");
	payload.SetString("message", text);
	payload.SetString("name", name);
	if (Admin_IsHuman(target) && target != client && TitanAPI_GetSteamId64(target, targetSteamId, sizeof(targetSteamId)))
	{
		payload.SetString("targetSteamId", targetSteamId);
	}
	TitanAPI_Emit(client, TITAN_EV_ADMIN_LOG, payload, TITAN_EV_ADMIN_LOG_FLAGS);
	delete payload;
	return Plugin_Continue;
}
