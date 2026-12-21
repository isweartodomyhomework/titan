// titan-missions: the credits the MvM money magnet counts (#1087): the credit
// packs the robots drop (item_currencypack_* and mvm_pickup_currency). Their
// limits and state are declared in sidequest-mvm.sp. Stock TF2 entities, props and events
// only. Every hook returns at once unless its kind runs.

/** Money: a player of the quest team picked up a credit pack (a Scout's pull counts too). */
public void SideQuestMvM_OnPickup(Event event, const char[] name, bool dontBroadcast)
{
	if (g_iSqKind != SQ_KIND_MONEY)
	{
		return;
	}
	int client = event.GetInt("player");
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || GetClientTeam(client) != g_iSqTeam)
	{
		return;
	}
	if (!g_bSqBot[client] && QL_IsHuman(client))
	{
		g_bSqContributor[client] = true;
	}
	float from[3];
	float at[3];
	GetClientAbsOrigin(client, from);
	int best = -1;
	float bestDistance = SQ_MONEY_REACH;
	for (int slot = 0; slot < g_iSqPackCount; slot++)
	{
		int pack = EntRefToEntIndex(g_iSqPacks[slot]);
		if (g_bSqPackPicked[slot] || pack == INVALID_ENT_REFERENCE)
		{
			continue;
		}
		GetEntPropVector(pack, Prop_Data, "m_vecAbsOrigin", at);
		float distance = GetVectorDistance(from, at);
		if (distance < bestDistance)
		{
			best = slot;
			bestDistance = distance;
		}
	}
	if (best != -1)
	{
		g_bSqPackPicked[best] = true;
		g_iSqPacksPicked++;
		return;
	}
	// No tracked pack near the player: the pack removed this tick or the next is this pickup's.
	int tick = GetGameTickCount();
	if (tick != g_iSqPickupTick)
	{
		g_iSqPickupTick = tick;
		g_iSqPickupBank = 0;
	}
	g_iSqPickupBank++;
}

/** Money: a credit pack the robots dropped after the start. */
void SideQuestMvM_OnEntityCreated(int entity, const char[] classname)
{
	if (g_iSqKind != SQ_KIND_MONEY || g_bSqWaveOver || g_iSqPackCount >= SQ_MONEY_MAX || entity <= 0
		|| StrContains(classname, "item_currencypack", false) != 0)
	{
		return;
	}
	g_iSqPacks[g_iSqPackCount] = EntIndexToEntRef(entity);
	g_bSqPackPicked[g_iSqPackCount] = false;
	g_iSqPackCount++;
	g_iSqPacksDropped++;
}

/** Money: a tracked pack is gone, picked up or lost (expired, or fell out of the map). */
void SideQuestMvM_OnEntityDestroyed(int entity)
{
	if (g_iSqKind != SQ_KIND_MONEY || g_iSqPackCount == 0 || entity <= 0)
	{
		return;
	}
	int ref = EntIndexToEntRef(entity);
	for (int slot = 0; slot < g_iSqPackCount; slot++)
	{
		if (g_iSqPacks[slot] != ref)
		{
			continue;
		}
		bool picked = g_bSqPackPicked[slot];
		if (!picked && g_iSqPickupBank > 0 && GetGameTickCount() - g_iSqPickupTick <= 1)
		{
			g_iSqPickupBank--;
			g_iSqPacksPicked++;
			picked = true;
		}
		// Red packs are paid already: losing one costs nothing.
		bool paid = HasEntProp(entity, Prop_Send, "m_bDistributed") && GetEntProp(entity, Prop_Send, "m_bDistributed") != 0;
		g_iSqPackCount--;
		g_iSqPacks[slot] = g_iSqPacks[g_iSqPackCount];
		g_bSqPackPicked[slot] = g_bSqPackPicked[g_iSqPackCount];
		if (!picked && !paid && !g_bSqWaveOver && SideQuestMvM_WaveRunning())
		{
			g_iSqPacksLost++;
		}
		return;
	}
}

/** Money: tracked packs still on the ground. */
int SideQuestMvM_PacksOnGround()
{
	int count = 0;
	for (int slot = 0; slot < g_iSqPackCount; slot++)
	{
		if (!g_bSqPackPicked[slot])
		{
			count++;
		}
	}
	return count;
}

/** Money: a "Credits" marker over each pack on the ground (up to SQ_ANNOTATION_TARGETS). */
void SideQuestMvM_MarkPacks()
{
	float none[3];
	int marked = 0;
	for (int slot = 0; slot < g_iSqPackCount && marked < SQ_ANNOTATION_TARGETS; slot++)
	{
		int pack = EntRefToEntIndex(g_iSqPacks[slot]);
		if (!g_bSqPackPicked[slot] && pack != INVALID_ENT_REFERENCE)
		{
			SideQuestHud_Mark(SQ_ANNOTATION_ID + 10 + marked, pack, none, "Credits");
			marked++;
		}
	}
	for (int index = marked; index < g_iSqPacksMarked; index++)
	{
		SideQuestHud_Hide(SQ_ANNOTATION_ID + 10 + index);
	}
	g_iSqPacksMarked = marked;
}
