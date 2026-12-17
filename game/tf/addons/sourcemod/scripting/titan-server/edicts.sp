// titan-server: edict watchdog (#730, #39).
//
// The engine hands a freed edict out again only about a second after it was
// freed. On x1000 a burst of rockets, pipes, syringes, ragdolls and drops can
// free several hundred edicts a second, so the 2048 slots run out
// ("ED_Alloc: no free edicts", the server crashes) while far fewer are in use.
// A 32-player bot test crashed this way with about 1,560 in use and 488 freed
// in the last second.
//
// It counts the edicts freed in the last EDICTS_LOCK_TICKS ticks of 0.1 s
// ("locked"), at once on every free and again every tick, and:
// - publishes the locked count as titan_edicts_locked. Titan_EntityRoom()
//   (common/entity.inc) counts it as used, so cosmetic and loot spawns stop
//   while the real table is still safe;
// - raises Edict Limiter's spawn block (ed_lowedict_block_threshold) by the
//   same count, so the engine's own spawns are refused for a moment instead
//   of crashing the server. This must follow each free at once: a boss or a
//   round of explosions frees and refills hundreds within one tick. Without
//   that plugin only the first part works;
// - removes dropped weapons and ammo packs while fewer than
//   EDICTS_SWEEP_FREE slots are really free, a few per tick.
// `sm_edicts` prints the numbers; the map's peak is logged at map end.

#define EDICTS_TICK 0.1
#define EDICTS_LOCK_TICKS 13
// Room kept for spawns Edict Limiter never refuses (scenes, viewmodels,
// info_target and others). 32 players dying in one tick on x1000 needed more
// than 48.
#define EDICTS_BLOCK_MARGIN 256
// Edict Limiter's highest accepted block threshold.
#define EDICTS_BLOCK_MAX 1920
#define EDICTS_SWEEP_FREE 640
#define EDICTS_SWEEP_MAX 16
#define EDICTS_LOG_EVERY 300

int g_iEdFreed[EDICTS_LOCK_TICKS];
int g_iEdSlot;
int g_iEdUsed;
int g_iEdLocked;
int g_iEdLockedNow;
// Off from map end to map start: the teardown frees every edict at once.
bool g_bEdLive;
int g_iEdPeak;
int g_iEdPeakUsed;
int g_iEdPeakLocked;
int g_iEdMaxUsed;
int g_iEdSwept;
int g_iEdTightTicks;
ConVar g_cvEdLocked;
ConVar g_cvEdBlock;

void Edicts_Init()
{
	g_cvEdLocked = CreateConVar("titan_edicts_locked", "0", "Edicts freed in the last 1.3 s, still unusable for the engine. Set by titan-server on every free and every 0.1 s; read by Titan_EntityRoom().", FCVAR_DONTRECORD);
	RegAdminCmd("sm_edicts", Command_Edicts, ADMFLAG_GENERIC, "Edicts in use, recently freed and free, and this map's peak.");
}

void Edicts_OnMapStart()
{
	for (int i = 0; i < EDICTS_LOCK_TICKS; i++)
	{
		g_iEdFreed[i] = 0;
	}
	g_iEdPeak = g_iEdPeakUsed = g_iEdPeakLocked = g_iEdMaxUsed = g_iEdSwept = g_iEdTightTicks = 0;
	g_cvEdBlock = FindConVar("ed_lowedict_block_threshold");
	g_iEdLockedNow = 0;
	Edicts_Publish(0);
	g_bEdLive = true;
	CreateTimer(EDICTS_TICK, Timer_Edicts, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

void Edicts_OnMapEnd()
{
	g_bEdLive = false;
	Edicts_Publish(0);
	// The recently freed count is an upper bound: round restarts free and
	// refill hundreds of edicts at once, so the busiest moment can pass the limit.
	LogMessage("Edicts on this map: up to %d of %d in use; busiest moment %d in use + %d recently freed; %d s near the limit, %d drops cleared",
		g_iEdMaxUsed, GetMaxEntities(), g_iEdPeakUsed, g_iEdPeakLocked, g_iEdTightTicks / 10, g_iEdSwept);
}

void Edicts_OnPluginEnd()
{
	if (g_cvEdBlock != null)
	{
		g_cvEdBlock.RestoreDefault();
	}
}

void Edicts_OnEntityDestroyed(int entity)
{
	// Entities without an edict come as a negative reference.
	if (g_bEdLive && entity > MaxClients && entity < GetMaxEntities())
	{
		g_iEdFreed[g_iEdSlot]++;
		Edicts_Publish(++g_iEdLockedNow);
	}
}

/** Tell Titan_EntityRoom() and Edict Limiter how many edicts are locked. */
static void Edicts_Publish(int locked)
{
	if (g_cvEdLocked != null)
	{
		g_cvEdLocked.IntValue = locked;
	}
	if (g_cvEdBlock != null)
	{
		g_cvEdBlock.IntValue = locked + EDICTS_BLOCK_MARGIN < EDICTS_BLOCK_MAX ? locked + EDICTS_BLOCK_MARGIN : EDICTS_BLOCK_MAX;
	}
}

public Action Timer_Edicts(Handle timer)
{
	int locked = 0;
	for (int i = 0; i < EDICTS_LOCK_TICKS; i++)
	{
		locked += g_iEdFreed[i];
	}
	g_iEdSlot = (g_iEdSlot + 1) % EDICTS_LOCK_TICKS;
	g_iEdLockedNow = locked - g_iEdFreed[g_iEdSlot];
	g_iEdFreed[g_iEdSlot] = 0;
	Edicts_Publish(g_iEdLockedNow);

	g_iEdLocked = locked;
	g_iEdUsed = MaxClients + 1 + Titan_GetEntityCount();

	if (g_iEdUsed > g_iEdMaxUsed)
	{
		g_iEdMaxUsed = g_iEdUsed;
	}
	int busy = g_iEdUsed + locked;
	if (busy > g_iEdPeak)
	{
		g_iEdPeak = busy;
		g_iEdPeakUsed = g_iEdUsed;
		g_iEdPeakLocked = locked;
	}

	int room = GetMaxEntities() - busy;
	if (room < EDICTS_SWEEP_FREE)
	{
		g_iEdTightTicks++;
		g_iEdSwept += Edicts_Sweep(EDICTS_SWEEP_MAX);
		if (g_iEdTightTicks % EDICTS_LOG_EVERY == 1)
		{
			LogMessage("Edicts near the limit: %d in use, %d recently freed, %d free; spawn block below %d free",
				g_iEdUsed, locked, room, locked + EDICTS_BLOCK_MARGIN);
		}
	}
	return Plugin_Continue;
}

/** Removes up to `max` dropped weapons, then ammo packs. Returns how many. */
int Edicts_Sweep(int max)
{
	static const char kinds[][] = { "tf_dropped_weapon", "tf_ammo_pack" };
	int removed = 0;
	for (int k = 0; k < sizeof(kinds) && removed < max; k++)
	{
		int entity = -1;
		while (removed < max && (entity = FindEntityByClassname(entity, kinds[k])) != -1)
		{
			RemoveEntity(entity);
			removed++;
		}
	}
	return removed;
}

public Action Command_Edicts(int client, int args)
{
	ReplyToCommand(client, "[titan] Edicts: %d in use, %d recently freed, %d free of %d. Most in use this map: %d. Spawn block: %s.",
		g_iEdUsed, g_iEdLocked, GetMaxEntities() - g_iEdUsed - g_iEdLocked, GetMaxEntities(), g_iEdMaxUsed,
		g_cvEdBlock != null ? "on" : "Edict Limiter not loaded");
	return Plugin_Handled;
}
