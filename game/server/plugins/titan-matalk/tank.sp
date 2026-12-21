// titan-matalk: the tank spawn lines in the game log (#1345).

public void OnEntityCreated(int entity, const char[] classname)
{
	if (g_bMaMap && StrEqual(classname, "tank_boss"))
	{
		RequestFrame(Frame_TankSpawned, EntIndexToEntRef(entity));
	}
}

// A frame later the tank has its health and place. A tank that the map holds before a wave runs
// (a prop, a cut scene) is logged apart, so "tank spawned in a wave" means the popfile sent it.
void Frame_TankSpawned(int ref)
{
	int entity = EntRefToEntIndex(ref);
	if (entity == INVALID_ENT_REFERENCE)
	{
		return;
	}
	float pos[3];
	GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", pos);
	int health = GetEntProp(entity, Prop_Data, "m_iHealth");
	if (GameRules_GetRoundState() == RoundState_RoundRunning)
	{
		g_iTanks++;
		LogToGame("titan-matalk: tank spawned in a wave (%d this round, health %d, at %.0f %.0f %.0f)", g_iTanks, health, pos[0], pos[1], pos[2]);
	}
	else
	{
		LogToGame("titan-matalk: tank entity outside a wave (map prop or cut scene, health %d, at %.0f %.0f %.0f)", health, pos[0], pos[1], pos[2]);
	}
}
