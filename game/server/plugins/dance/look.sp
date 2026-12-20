// The dance plugins' shared part (default-dance.sp, smugdance.sp; titantf/titan#916).
// Dance_PlayTaunt plays the scene of a taunt item the player does not own (gamedata tf2.titan, as titan-cosmetics'
// !taunt, without TF2Items). Dance_Wear puts the dance model on the player for the taunt, Dance_Restore puts the
// player's own look back.
//
// An !mm skin (titan-cosmetics) is a custom model plus a bonemerged tf_wearable that shows the skin
// (m_nModelIndexOverrides), with the player's own model faded out (m_nRenderFX 6). The old plugins set the dance
// model on that faded-out player and cleared the custom model at the end: an !mm player danced invisible under
// the skin and lost the skin after the dance (an MvM robot its robot model). Here the look is saved first, the
// player shown and the skin wearable hidden for the dance, and all of it put back when the taunt ends, at death,
// at respawn and when the plugin unloads.

#define DANCE_HIDE_MAX 32

enum struct DanceLook
{
	bool saved;
	char model[PLATFORM_MAX_PATH];
	int classAnims;
	int rotates;
	int renderFx;
	RenderMode mode;
	int alpha;
	int body;
	int hidden;
}

Handle g_hDanceTaunt;
DanceLook g_DanceLook[MAXPLAYERS + 1];
int g_DanceHide[MAXPLAYERS + 1][DANCE_HIDE_MAX];            // entity references
RenderMode g_DanceHideMode[MAXPLAYERS + 1][DANCE_HIDE_MAX];
int g_DanceHideAlpha[MAXPLAYERS + 1][DANCE_HIDE_MAX];

void Dance_LoadGameData()
{
	GameData conf = new GameData("tf2.titan");
	if (conf == null)
	{
		SetFailState("gamedata tf2.titan not found");
	}
	StartPrepSDKCall(SDKCall_Player);
	if (PrepSDKCall_SetFromConf(conf, SDKConf_Signature, "CTFPlayer::PlayTauntSceneFromItem"))
	{
		PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
		PrepSDKCall_SetReturnInfo(SDKType_Bool, SDKPass_Plain);
		g_hDanceTaunt = EndPrepSDKCall();
	}
	delete conf;
	if (g_hDanceTaunt == null)
	{
		SetFailState("CTFPlayer::PlayTauntSceneFromItem missing from gamedata tf2.titan");
	}
}

/** Plays the scene of taunt item `itemDef` from a temporary tf_wearable_vm; true when the taunt started. */
bool Dance_PlayTaunt(int client, int itemDef)
{
	int entity = CreateEntityByName("tf_wearable_vm");
	if (entity <= MaxClients || !IsValidEntity(entity))
	{
		return false;
	}
	SetEntProp(entity, Prop_Send, "m_iItemDefinitionIndex", itemDef);
	SetEntProp(entity, Prop_Send, "m_bInitialized", 1);
	SetEntProp(entity, Prop_Send, "m_iEntityQuality", 6);
	SetEntProp(entity, Prop_Send, "m_iEntityLevel", 1);
	DispatchSpawn(entity);
	Address item = GetEntityAddress(entity) + view_as<Address>(FindSendPropInfo("CTFWearable", "m_Item"));
	bool started = SDKCall(g_hDanceTaunt, client, item);
	RemoveEntity(entity);
	return started;
}

/**
 * Shows `model` on the player for the dance. hideAll: hats, weapons and the canteen are hidden too (the Smug model
 * does not fit them); else only a skin wearable, the player model of an !mm skin.
 */
void Dance_Wear(int client, const char[] model, bool hideAll)
{
	int r, g, b, a;
	GetEntityRenderColor(client, r, g, b, a);
	if (!g_DanceLook[client].saved)
	{
		DanceLook look;
		look.saved = true;
		GetEntPropString(client, Prop_Send, "m_iszCustomModel", look.model, sizeof(look.model));
		look.classAnims = GetEntProp(client, Prop_Send, "m_bUseClassAnimations");
		look.rotates = GetEntProp(client, Prop_Send, "m_bCustomModelRotates");
		look.renderFx = GetEntProp(client, Prop_Send, "m_nRenderFX");
		look.mode = GetEntityRenderMode(client);
		look.alpha = a;
		look.body = GetEntProp(client, Prop_Send, "m_nBody");
		g_DanceLook[client] = look;
		Dance_HideItems(client, hideAll);
	}
	SetEntProp(client, Prop_Send, "m_nRenderFX", 0);
	if (GetEntityRenderMode(client) == RENDER_NONE)
	{
		SetEntityRenderMode(client, RENDER_NORMAL);
	}
	SetEntityRenderColor(client, r, g, b, 255);
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bCustomModelRotates", 1);
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", 1);
}

/** Puts back what Dance_Wear changed. Nothing to do when the player is not dancing. */
void Dance_Restore(int client)
{
	if (!g_DanceLook[client].saved)
	{
		return;
	}
	DanceLook look;
	look = g_DanceLook[client];
	g_DanceLook[client].saved = false;
	int r, g, b, a;
	for (int i = 0; i < look.hidden; i++)
	{
		int entity = EntRefToEntIndex(g_DanceHide[client][i]);
		if (entity > MaxClients && IsValidEntity(entity))
		{
			GetEntityRenderColor(entity, r, g, b, a);
			SetEntityRenderMode(entity, g_DanceHideMode[client][i]);
			SetEntityRenderColor(entity, r, g, b, g_DanceHideAlpha[client][i]);
		}
	}
	if (!IsClientInGame(client))
	{
		return;
	}
	SetVariantString(look.model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", look.classAnims);
	SetEntProp(client, Prop_Send, "m_bCustomModelRotates", look.rotates);
	SetEntProp(client, Prop_Send, "m_nRenderFX", look.renderFx);
	SetEntProp(client, Prop_Send, "m_nBody", look.body);
	GetEntityRenderColor(client, r, g, b, a);
	SetEntityRenderMode(client, look.mode);
	SetEntityRenderColor(client, r, g, b, look.alpha);
}

/** A disconnected player's slot: forget the look without touching entities that may be someone else's now. */
void Dance_Forget(int client)
{
	g_DanceLook[client].saved = false;
	g_DanceLook[client].hidden = 0;
}

void Dance_HideItems(int client, bool all)
{
	g_DanceLook[client].hidden = 0;
	char classname[64];
	int max = GetMaxEntities();
	for (int entity = MaxClients + 1; entity < max; entity++)
	{
		if (!IsValidEntity(entity) || !HasEntProp(entity, Prop_Send, "m_hOwnerEntity")
			|| GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") != client
			|| !GetEntityClassname(entity, classname, sizeof(classname)))
		{
			continue;
		}
		bool wearable = strncmp(classname, "tf_wearable", 11) == 0 && !StrEqual(classname, "tf_wearable_vm");
		if (all ? (wearable || StrEqual(classname, "tf_powerup_bottle")) : (wearable && Dance_IsSkinWearable(entity)))
		{
			Dance_Hide(client, entity);
		}
	}
	if (!all)
	{
		return;
	}
	int weapons = GetEntPropArraySize(client, Prop_Send, "m_hMyWeapons");
	for (int i = 0; i < weapons; i++)
	{
		int weapon = GetEntPropEnt(client, Prop_Send, "m_hMyWeapons", i);
		if (weapon > MaxClients && IsValidEntity(weapon))
		{
			Dance_Hide(client, weapon);
		}
	}
}

/** A wearable that shows a whole player model: an !mm skin (model override) or a robot or class model. */
bool Dance_IsSkinWearable(int entity)
{
	if (HasEntProp(entity, Prop_Send, "m_nModelIndexOverrides")
		&& GetEntProp(entity, Prop_Send, "m_nModelIndexOverrides", _, 0) > 0)
	{
		return true;
	}
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(entity, Prop_Data, "m_ModelName", model, sizeof(model));
	return StrContains(model, "models/bots/", false) == 0
		|| (StrContains(model, "models/player/", false) == 0 && StrContains(model, "models/player/items/", false) != 0);
}

void Dance_Hide(int client, int entity)
{
	int n = g_DanceLook[client].hidden;
	if (n >= DANCE_HIDE_MAX)
	{
		return;
	}
	int r, g, b, a;
	GetEntityRenderColor(entity, r, g, b, a);
	g_DanceHide[client][n] = EntIndexToEntRef(entity);
	g_DanceHideMode[client][n] = GetEntityRenderMode(entity);
	g_DanceHideAlpha[client][n] = a;
	g_DanceLook[client].hidden = n + 1;
	SetEntityRenderMode(entity, RENDER_TRANSCOLOR);
	SetEntityRenderColor(entity, r, g, b, 0);
}
