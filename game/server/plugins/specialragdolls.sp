// specialragdolls: !ragdoll, a reserved-slot player picks how the players they kill fall (burning,
// electrocuted, gold, ice, high velocity, Cow Mangler dissolve, decapitated or random).
// [TF2] Special Ragdolls 1.0 by Nanochip, the old titan Multi-Mod server's plugin, ported to the
// SourceMod 1.12 compiler (titantf/titan#50). The old build set the ragdoll's player through
// `m_iPlayerIndex`, which TF2 no longer has (it is the handle `m_hPlayer` now): every special kill threw
// "Property m_iPlayerIndex not found", left an entity it never spawned and removed the body, so the
// player who died fell as nothing. The ragdoll also spawned at the world origin (its position was never
// read) and the timers held client indexes. Same command, cookie and access. Built by setup.sh when
// TITAN_HUB_PLUGINS names specialragdolls.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <sdktools>
#include <clientprefs>
#include <tf2>
#include <tf2_stocks>
#include <titan/common/tag>

#define PLUGIN_VERSION "1.1.0"

#define RAGDOLL_NONE 0
#define RAGDOLL_BURNING 1
#define RAGDOLL_ELECTROCUTED 2
#define RAGDOLL_GOLD 3
#define RAGDOLL_ICE 4
#define RAGDOLL_VELOCITY 5
#define RAGDOLL_DISSOLVE 6
#define RAGDOLL_DECAPITATE 7
#define RAGDOLL_RANDOM 8

#define RAGDOLL_LIFETIME "20"

static const char g_sRagdollNames[][] = {
	"No Special Ragdoll", "Burning", "Electrocuted", "Gold", "Ice",
	"High Velocity", "Cow Mangler Dissolve", "Head Decapitation", "Random"
};

Cookie g_hCookie;
int g_iType[MAXPLAYERS + 1];

public Plugin myinfo =
{
	name        = "[TF2] Special Ragdolls",
	author      = "Nanochip, titan.tf",
	description = "When you kill someone, turn their ragdoll into something special.",
	version     = PLUGIN_VERSION,
	url         = "https://titan.tf"
};

public void OnPluginStart()
{
	g_hCookie = new Cookie("specialragdolls_cookie", "", CookieAccess_Private);
	RegAdminCmd("sm_ragdoll", Cmd_Ragdoll, ADMFLAG_CUSTOM6, "Pick how the players you kill fall");
	HookEvent("player_death", Event_PlayerDeath, EventHookMode_Pre);
	HookEvent("player_death", Event_PlayerDeathPost, EventHookMode_Post);

	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && AreClientCookiesCached(i))
		{
			OnClientCookiesCached(i);
			OnClientPostAdminCheck(i);
		}
	}
}

public void OnClientConnected(int client)
{
	g_iType[client] = RAGDOLL_NONE;
}

public void OnClientCookiesCached(int client)
{
	char value[8];
	g_hCookie.Get(client, value, sizeof(value));
	g_iType[client] = ClampType(StringToInt(value));
}

public void OnClientPostAdminCheck(int client)
{
	if (!CheckCommandAccess(client, "sm_ragdoll", ADMFLAG_RESERVATION, false))
	{
		g_iType[client] = RAGDOLL_NONE;
	}
}

public void OnEntityCreated(int entity, const char[] classname)
{
	// TF2 leaves these at 0 on a ragdoll it did not make itself: the body would have no head.
	if (StrEqual(classname, "tf_ragdoll"))
	{
		SetEntPropFloat(entity, Prop_Send, "m_flHeadScale", 1.0);
		SetEntPropFloat(entity, Prop_Send, "m_flTorsoScale", 1.0);
		SetEntPropFloat(entity, Prop_Send, "m_flHandScale", 1.0);
	}
}

public Action Cmd_Ragdoll(int client, int args)
{
	if (client <= 0 || !IsClientInGame(client))
	{
		return Plugin_Handled;
	}
	if (args > 0)
	{
		char arg[8];
		GetCmdArg(1, arg, sizeof(arg));
		SetType(client, StringToInt(arg));
	}
	RagdollMenu(client);
	return Plugin_Handled;
}

static int ClampType(int type)
{
	return type < RAGDOLL_NONE ? RAGDOLL_NONE : (type > RAGDOLL_RANDOM ? RAGDOLL_RANDOM : type);
}

static void SetType(int client, int type)
{
	g_iType[client] = ClampType(type);
	char value[8];
	IntToString(g_iType[client], value, sizeof(value));
	g_hCookie.Set(client, value);
}

static void RagdollMenu(int client)
{
	Menu menu = new Menu(RagdollMenuHandler);
	menu.SetTitle("Select your enemies' ragdolls:");
	char info[8];
	for (int i = 0; i < sizeof(g_sRagdollNames); i++)
	{
		IntToString(i, info, sizeof(info));
		menu.AddItem(info, g_sRagdollNames[i], i == g_iType[client] ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	menu.Display(client, 20);
}

public int RagdollMenuHandler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char info[8], display[32];
		int style;
		menu.GetItem(item, info, sizeof(info), style, display, sizeof(display));
		SetType(client, StringToInt(info));
		PrintToChat(client, "%sYour enemies' ragdolls are set to: %s.", TITAN_TAG_PLAIN, display);
		RagdollMenu(client);
	}
	return 0;
}

/** The ragdoll the attacker gives this kill (a random one resolved), or RAGDOLL_NONE. */
static int KillRagdoll(Event event, int &victim)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	victim = GetClientOfUserId(event.GetInt("userid"));
	if (attacker <= 0 || victim <= 0 || attacker == victim || !IsClientInGame(attacker) || !IsClientInGame(victim))
	{
		return RAGDOLL_NONE;
	}
	if (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER)
	{
		return RAGDOLL_NONE; // a feigned death keeps the fake body TF2 made
	}
	int type = g_iType[attacker];
	return type == RAGDOLL_RANDOM ? GetRandomInt(RAGDOLL_BURNING, RAGDOLL_DECAPITATE) : type;
}

// One kill's pick, shared by the pre and post hooks of the same event.
static int g_iPicked;

public Action Event_PlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim;
	g_iPicked = KillRagdoll(event, victim);
	if (g_iPicked == RAGDOLL_NONE || g_iPicked == RAGDOLL_DISSOLVE)
	{
		return Plugin_Continue;
	}
	int ragdoll = CreateEntityByName("tf_ragdoll");
	if (ragdoll == -1)
	{
		return Plugin_Continue;
	}
	float origin[3];
	GetClientAbsOrigin(victim, origin);
	SetEntPropVector(ragdoll, Prop_Send, "m_vecRagdollOrigin", origin);
	if (HasEntProp(ragdoll, Prop_Send, "m_hPlayer"))
	{
		SetEntPropEnt(ragdoll, Prop_Send, "m_hPlayer", victim);
	}
	else if (HasEntProp(ragdoll, Prop_Send, "m_iPlayerIndex"))
	{
		SetEntProp(ragdoll, Prop_Send, "m_iPlayerIndex", victim);
	}
	switch (g_iPicked)
	{
		case RAGDOLL_BURNING: SetEntProp(ragdoll, Prop_Send, "m_bBurning", 1);
		case RAGDOLL_ELECTROCUTED: SetEntProp(ragdoll, Prop_Send, "m_bElectrocuted", 1);
		case RAGDOLL_GOLD: SetEntProp(ragdoll, Prop_Send, "m_bGoldRagdoll", 1);
		case RAGDOLL_ICE: SetEntProp(ragdoll, Prop_Send, "m_bIceRagdoll", 1);
		case RAGDOLL_VELOCITY:
		{
			float vel[3] = { -180000.552734, -1800.552734, 800000.552734 };
			SetEntPropVector(ragdoll, Prop_Send, "m_vecRagdollVelocity", vel);
			SetEntPropVector(ragdoll, Prop_Send, "m_vecForce", vel);
		}
		case RAGDOLL_DECAPITATE: SetEntProp(ragdoll, Prop_Send, "m_iDamageCustom", view_as<int>(TF_CUSTOM_DECAPITATION));
	}
	SetEntProp(ragdoll, Prop_Send, "m_iTeam", GetClientTeam(victim));
	SetEntProp(ragdoll, Prop_Send, "m_iClass", view_as<int>(TF2_GetPlayerClass(victim)));
	SetEntProp(ragdoll, Prop_Send, "m_nForceBone", 1);
	if (!DispatchSpawn(ragdoll))
	{
		RemoveEntity(ragdoll);
		return Plugin_Continue;
	}
	SetVariantString("OnUser1 !self:Kill::" ... RAGDOLL_LIFETIME ... ":1");
	AcceptEntityInput(ragdoll, "AddOutput");
	AcceptEntityInput(ragdoll, "FireUser1");
	// TF2 makes the normal body after this hook: remove it on the next frame.
	RequestFrame(Frame_RemoveBody, GetClientUserId(victim));
	return Plugin_Continue;
}

public void Event_PlayerDeathPost(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iPicked == RAGDOLL_DISSOLVE)
	{
		int victim = GetClientOfUserId(event.GetInt("userid"));
		if (victim > 0)
		{
			CreateTimer(0.1, Timer_DissolveRagdoll, GetClientUserId(victim), TIMER_FLAG_NO_MAPCHANGE);
		}
	}
	g_iPicked = RAGDOLL_NONE;
}

/** The victim's own ragdoll entity (TF2's body), or -1. */
static int BodyOf(int userid)
{
	int victim = GetClientOfUserId(userid);
	if (victim <= 0 || !IsClientInGame(victim))
	{
		return -1;
	}
	int body = GetEntPropEnt(victim, Prop_Send, "m_hRagdoll");
	return body > MaxClients && IsValidEntity(body) ? body : -1;
}

public void Frame_RemoveBody(int userid)
{
	int body = BodyOf(userid);
	if (body != -1)
	{
		RemoveEntity(body);
	}
}

public Action Timer_DissolveRagdoll(Handle timer, int userid)
{
	int body = BodyOf(userid);
	if (body == -1)
	{
		return Plugin_Stop;
	}
	int dissolver = CreateEntityByName("env_entity_dissolver");
	if (dissolver == -1)
	{
		return Plugin_Stop;
	}
	DispatchKeyValue(dissolver, "dissolvetype", "0");
	DispatchKeyValue(dissolver, "magnitude", "1");
	DispatchKeyValue(dissolver, "target", "!activator");
	AcceptEntityInput(dissolver, "Dissolve", body);
	RemoveEntity(dissolver);
	return Plugin_Stop;
}
