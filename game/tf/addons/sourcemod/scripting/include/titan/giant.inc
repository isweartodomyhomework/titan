// Giant robots (MvM, Attack on Teufort, Legends): told apart by what the game
// knows, never by name. TF2 marks a popfile's giants with m_bIsMiniBoss and
// draws them bigger (1.75 by default); custom popfiles name their giants
// anything, so "Giant"/"Super"/"Major" in the name missed them
// (titantf/titan#812). A Sentry Buster is a miniboss too but no giant.
#if defined _titan_giant_included
 #endinput
#endif
#define _titan_giant_included

#include <sdktools>

/** A robot drawn at least this big is a giant even without the miniboss flag. */
#define TITAN_GIANT_MIN_SCALE 1.5
/** Part of the Sentry Buster's stock model path. */
#define TITAN_BUSTER_MODEL "bot_sentry_buster"

/** Pure rule (tests/test-titan-giant.sp): miniboss flag or giant size, and no Sentry Buster. */
stock bool Titan_IsGiantBy(bool miniBoss, float scale, bool buster)
{
	return !buster && (miniBoss || scale >= TITAN_GIANT_MIN_SCALE);
}

/** A Sentry Buster: robots wear its stock model (as custom model or as their own). */
stock bool Titan_IsBusterModel(int client)
{
	char model[PLATFORM_MAX_PATH];
	if (HasEntProp(client, Prop_Send, "m_iszCustomModel"))
	{
		GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
		if (StrContains(model, TITAN_BUSTER_MODEL, false) != -1)
		{
			return true;
		}
	}
	GetClientModel(client, model, sizeof(model));
	return StrContains(model, TITAN_BUSTER_MODEL, false) != -1;
}

/** `client` is a giant right now (still true in its player_death / player_hurt). */
stock bool Titan_IsGiant(int client)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return false;
	}
	bool miniBoss = HasEntProp(client, Prop_Send, "m_bIsMiniBoss") && GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0;
	float scale = HasEntProp(client, Prop_Send, "m_flModelScale") ? GetEntPropFloat(client, Prop_Send, "m_flModelScale") : 1.0;
	if (!miniBoss && scale < TITAN_GIANT_MIN_SCALE)
	{
		return false;
	}
	return Titan_IsGiantBy(miniBoss, scale, Titan_IsBusterModel(client));
}
