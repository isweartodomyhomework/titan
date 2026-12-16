// addcond: maps set player conditions with their triggers. A trigger_multiple named "addcond <condition>
// <seconds>" adds the condition to the player who touches it, "removecond <condition>" takes it away.
// Add Condition 1.0 by Panzer, the old titan Multi-Mod server's plugin, rewritten from its compiled file
// (titantf/titan#593). The old build threw "Client index is invalid" when a projectile or a pet touched any
// trigger. Built by setup.sh when TITAN_HUB_PLUGINS names addcond.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>

public Plugin myinfo =
{
	name        = "Add Condition",
	author      = "Panzer, titan.tf",
	description = "Lets you set player's conditions through triggers",
	version     = "1.1.0",
	url         = "https://titan.tf"
};

public void OnPluginStart()
{
	HookEntityOutput("trigger_multiple", "OnTrigger", OnTrigger);
}

void OnTrigger(const char[] output, int caller, int activator, float delay)
{
	if (activator < 1 || activator > MaxClients || !IsClientInGame(activator) || !IsPlayerAlive(activator))
		return;

	char name[64], part[3][32];
	GetEntPropString(caller, Prop_Data, "m_iName", name, sizeof name);
	if (ExplodeString(name, " ", part, sizeof part, sizeof part[]) < 2)
		return;

	TFCond cond = view_as<TFCond>(StringToInt(part[1]));
	if (StrEqual(part[0], "addcond"))
	{
		TF2_AddCondition(activator, cond, StringToFloat(part[2]));
		if (cond == TFCond_RestrictToMelee)
		{
			int melee = GetPlayerWeaponSlot(activator, TFWeaponSlot_Melee);
			if (melee != -1)
				SetEntPropEnt(activator, Prop_Send, "m_hActiveWeapon", melee);
		}
	}
	else if (StrEqual(part[0], "removecond"))
		TF2_RemoveCondition(activator, cond);
}
