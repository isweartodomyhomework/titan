// titan-consumables: the Encore Ticket (titantf/titan#928). Using one makes
// the player's round-end music (REM) play at the next round end, win or lose,
// MvM too. The latest use takes over (takeover.sp); when the holder leaves,
// the newest earlier ticket of a player still here counts, else titan-effects
// picks as usual. titan-effects asks for the holder through the native
// TitanConsumables_TakeEncore when the round ends; that clears the claims.
// Claims are also cleared on map change.

/** titan-effects is loaded and knows the REM natives (else REM is off here). */
static bool Encore_RemOn()
{
	return GetFeatureStatus(FeatureType_Native, "TitanEffects_HasRem") == FeatureStatus_Available;
}

void Encore_OnMapStart()
{
	Takeover_Clear(TAKEOVER_ENCORE);
}

/** Refusals before the consume: the ticket is not spent. */
bool Encore_CheckUsable(int client)
{
	if (!Encore_RemOn())
	{
		Titan_PrintPlain(client, "\x07FF4040Round-end music is off on this server. The item was not consumed.");
	}
	else if (!TitanEffects_HasRem(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You need a Round End Music equipped to use an Encore Ticket. The item was not consumed.");
	}
	else if (Takeover_Holds(TAKEOVER_ENCORE, client, true))
	{
		Titan_PrintPlain(client, "\x07FF4040Your REM already plays at the end of this round. The item was not consumed.");
	}
	else if (Takeover_CooldownLeft(TAKEOVER_ENCORE) > 0)
	{
		Takeover_PrintCooldown(client, TAKEOVER_ENCORE);
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: claim the round-end music. False = refund. */
bool Encore_Apply(int client)
{
	if (!Encore_RemOn() || !TitanEffects_HasRem(client) || Takeover_Holds(TAKEOVER_ENCORE, client, true))
	{
		return false;
	}
	TakeoverClaim previous;
	bool took = Takeover_Claim(TAKEOVER_ENCORE, client, "", true, previous);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used an \x07FFD700Encore Ticket\x01: their REM plays at the end of this round.", name);
	if (took)
	{
		Titan_PrintPlainAll("The round-end music was taken from %s.", previous.name);
		int old = GetClientOfUserId(previous.userid);
		if (old != 0)
		{
			char taker[TITAN_CHAT_NAME_BYTES];
			TitanChat_StyledName(client, taker, sizeof(taker));
			Titan_PrintPlain(old, "%s\x07FF4040 took over your Encore Ticket. Your ticket stays spent.", taker);
		}
		LogMessage("Encore Ticket: %L claimed the round-end music, taken from \"%s\" (%s)", client, previous.name, previous.steamId);
	}
	else
	{
		LogMessage("Encore Ticket: %L claimed the round-end music", client);
	}
	return true;
}

/** Native TitanConsumables_TakeEncore(): whose REM plays at this round end (0 = the usual pick). */
public any Native_TakeEncore(Handle plugin, int numParams)
{
	TakeoverClaim claim;
	int client = 0;
	if (Takeover_Current(TAKEOVER_ENCORE, true, claim))
	{
		client = GetClientOfUserId(claim.userid);
		LogMessage("Encore Ticket: this round end plays the REM of %L", client);
	}
	Takeover_Clear(TAKEOVER_ENCORE);
	return client;
}
