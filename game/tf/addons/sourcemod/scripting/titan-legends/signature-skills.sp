// titan-legends: the signature skills themselves (#867). When each one is cast,
// its warning, wind-up, cooldown and cap: signature.sp.

static int s_iNukeCountdown;

/** Banner Barrage: rockets land within this of a marked spot. */
#define SIG_BARRAGE_RADIUS 200.0
/** Banner Barrage: the marked spots, fixed at the warning so a target can step off. */
static float s_fBarrageSpots[SIG_TARGETS_MAX][3];
static int s_iBarrageSpots;

/** Nuclear Option: a nuke at each of the spots where most targets stand (spots 1200 apart). */
void Sig_FireNukes(int client)
{
	float spots[SIG_NUKE_MAX][3], spot[3];
	int count = Sig_Scaled(1, 8, SIG_NUKE_MAX), launched = 0;
	for (int n = 0; n < count; n++)
	{
		if (!Sig_NukeSpot(client, spots, launched, spot))
		{
			break;
		}
		spots[launched] = spot;
		launched++;
		TitanConsumables_LaunchNuke(client, spot, !g_bRobotServer);
	}
	if (launched > 0)
	{
		// The nuke goes off 6.1 s after launch: 5 … 1 on screen.
		s_iNukeCountdown = 5;
		CreateTimer(1.0, Timer_NukeCountdown, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
}

bool Sig_NukeSpot(int client, const float taken[SIG_NUKE_MAX][3], int takenCount, float spot[3])
{
	float a[3], b[3];
	int best = 0, bestCount = 0;
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (!Sig_IsTarget(client, victim))
		{
			continue;
		}
		GetClientAbsOrigin(victim, a);
		bool covered = false;
		for (int t = 0; t < takenCount && !covered; t++)
		{
			covered = GetVectorDistance(a, taken[t]) < SIG_NUKE_RADIUS;
		}
		if (covered)
		{
			continue;
		}
		int near = 0;
		for (int other = 1; other <= MaxClients; other++)
		{
			if (Sig_IsTarget(client, other))
			{
				GetClientAbsOrigin(other, b);
				near += GetVectorDistance(a, b) <= SIG_NUKE_RADIUS ? 1 : 0;
			}
		}
		if (near > bestCount)
		{
			best = victim;
			bestCount = near;
		}
	}
	if (best == 0)
	{
		return false;
	}
	GetClientAbsOrigin(best, spot);
	return true;
}

public Action Timer_NukeCountdown(Handle timer)
{
	if (s_iNukeCountdown <= 0)
	{
		return Plugin_Stop;
	}
	PrintCenterTextAll("NUKE in %d s! Get away from the marked spot!", s_iNukeCountdown);
	EmitSoundToAll(SIG_SOUND_BEEP);
	s_iNukeCountdown--;
	return Plugin_Continue;
}

/** Wall of Text: 25% max health, thrown back and slowed for 2 s. */
void Sig_DoShockwave(int client)
{
	float pos[3], radius = Sig_Radius();
	GetClientAbsOrigin(client, pos);
	Titan_CreateParticleAt("ExplosionCore_MidAir", pos, 2.0);
	EmitAmbientSound(SIG_SOUND_BLAST, pos);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (!Sig_InRange(client, victim, radius))
		{
			continue;
		}
		Sig_Hurt(client, victim, 0.25, DMG_GENERIC);
		if (IsPlayerAlive(victim))
		{
			Sig_Push(client, victim, 700.0, 350.0);
			TF2_StunPlayer(victim, 2.0, 0.5, TF_STUNFLAG_SLOWDOWN, client);
		}
	}
}

/** Purple Inferno, one ring: 10% max health, set alight and pushed back within SIG_FIRE_RADIUS. */
void Sig_DoFireRing(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	Titan_CreateParticleAt("heavy_ring_of_fire", pos, 2.0);
	Titan_CreateParticleAt("ExplosionCore_MidAir", pos, 2.0);
	EmitAmbientSound(SIG_SOUND_FIRE, pos);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (!Sig_InRange(client, victim, SIG_FIRE_RADIUS))
		{
			continue;
		}
		Sig_Hurt(client, victim, 0.10, DMG_BURN);
		if (IsPlayerAlive(victim))
		{
			TF2_IgnitePlayer(victim, client, 6.0);
			Sig_Push(client, victim, 550.0, 250.0);
		}
	}
}

/** Hunter's Mark, the wind-up: the nearest targets within range are marked for death. */
void Sig_MarkTargets(int client)
{
	char title[128];
	Legends_Title(g_Boss, title, sizeof(title));
	int count = Sig_Scaled(1, 6, SIG_TARGETS_MAX);
	for (int i = 0; i < count; i++)
	{
		int victim = Sig_Nearest(client, SIG_MARK_RANGE);
		if (victim == 0)
		{
			break;
		}
		Sig_Pick(victim);
		TF2_AddCondition(victim, TFCond_MarkedForDeath, g_fSigWindups[Sig_Mark] + 1.0);
		PrintCenterText(victim, "%s marked you! Get out of his range!", title);
		EmitSoundToClient(victim, SIG_SOUND_BEEP);
	}
}

/** Hunter's Mark, the shot: through walls, 40% max health to each marked target still in range. */
void Sig_DoMarkShots(int client)
{
	float eye[3], target[3];
	int color[4] = { 255, 64, 64, 255 };
	GetClientEyePosition(client, eye);
	EmitSoundToAll(SIG_SOUND_SHOT);
	for (int i = 0; i < g_iSigTargetCount; i++)
	{
		int victim = GetClientOfUserId(g_iSigTargets[i]);
		if (victim == 0 || !Sig_IsTarget(client, victim))
		{
			continue;
		}
		GetClientEyePosition(victim, target);
		if (GetVectorDistance(eye, target) > SIG_MARK_RANGE)
		{
			continue;
		}
		TE_SetupBeamPoints(eye, target, g_iSigBeam, 0, 0, 0, 0.6, 4.0, 4.0, 1, 0.0, color, 0);
		TE_SendToAll();
		Sig_Hurt(client, victim, 0.40, DMG_BULLET);
	}
	g_iSigTargetCount = 0;
}

/** Thread Lock: 10% max health and stunned in place for 2 s. */
void Sig_DoLock(int client)
{
	float pos[3], radius = Sig_Radius();
	GetClientAbsOrigin(client, pos);
	Titan_CreateParticleAt("ping_circle", pos, 2.0);
	EmitSoundToAll(SIG_SOUND_BELL);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (!Sig_InRange(client, victim, radius))
		{
			continue;
		}
		Sig_Hurt(client, victim, 0.10, DMG_GENERIC);
		if (IsPlayerAlive(victim))
		{
			TF2_StunPlayer(victim, 2.0, 0.0, TF_STUNFLAG_BONKSTUCK, client);
		}
	}
}

/** Backstab Tour, one stab: behind the player who hurt the legend most (else the nearest), 60% max health. */
void Sig_DoStab(int client)
{
	int victim = 0;
	if (g_iBossDamageOf == g_iBossUserId)
	{
		for (int i = 1; i <= MaxClients; i++)
		{
			if (Sig_IsTarget(client, i) && !Sig_Picked(i) && g_iBossDamage[i] > 0
				&& (victim == 0 || g_iBossDamage[i] > g_iBossDamage[victim]))
			{
				victim = i;
			}
		}
	}
	if (victim == 0)
	{
		victim = Sig_Nearest(client, 0.0);
	}
	if (victim == 0)
	{
		return;
	}
	Sig_Pick(victim);
	float spot[3], angles[3], still[3];
	if (!Sig_BehindSpot(client, victim, spot))
	{
		return;
	}
	GetClientEyeAngles(victim, angles);
	angles[0] = 0.0;
	angles[2] = 0.0;
	TeleportEntity(client, spot, angles, still);
	Titan_CreateParticleAt("teleported_mvm_bot", spot, 2.0);
	EmitSoundToAll(SIG_SOUND_STAB);
	Sig_Hurt(client, victim, 0.60, DMG_CLUB);
}

/** A spot behind the victim (else to its side) with room for the legend's body and no wall in between. */
bool Sig_BehindSpot(int client, int victim, float spot[3])
{
	float origin[3], angles[3], fwd[3], right[3], mins[3], maxs[3], chest[3];
	GetClientAbsOrigin(victim, origin);
	GetClientEyeAngles(victim, angles);
	angles[0] = 0.0;
	angles[2] = 0.0;
	GetAngleVectors(angles, fwd, right, NULL_VECTOR);
	GetClientMins(client, mins);
	GetClientMaxs(client, maxs);
	float back = maxs[0] + 40.0;
	chest = origin;
	chest[2] += 32.0;
	for (int i = 0; i < 3; i++)
	{
		float side = i == 0 ? 0.0 : (i == 1 ? 1.0 : -1.0);
		for (int k = 0; k < 3; k++)
		{
			spot[k] = origin[k] + (side == 0.0 ? -fwd[k] : right[k] * side) * back;
		}
		spot[2] = origin[2] + 8.0;
		TR_TraceHullFilter(spot, spot, mins, maxs, MASK_PLAYERSOLID, Powers_TraceIgnorePlayers);
		if (TR_DidHit())
		{
			continue;
		}
		TR_TraceRayFilter(chest, spot, MASK_PLAYERSOLID, RayType_EndPoint, Powers_TraceIgnorePlayers);
		if (!TR_DidHit())
		{
			return true;
		}
	}
	return false;
}

/** Banner Barrage, the wind-up: a marker under each of the nearest targets in range (1, +1 per 6 humans, up to 4). */
void Sig_MarkBarrage(int client)
{
	char title[128];
	Legends_Title(g_Boss, title, sizeof(title));
	s_iBarrageSpots = 0;
	int count = Sig_Scaled(1, 6, SIG_TARGETS_MAX);
	for (int i = 0; i < count; i++)
	{
		int victim = Sig_Nearest(client, SIG_BARRAGE_RANGE);
		if (victim == 0)
		{
			break;
		}
		Sig_Pick(victim);
		GetClientAbsOrigin(victim, s_fBarrageSpots[s_iBarrageSpots]);
		Titan_CreateParticleAt("ping_circle", s_fBarrageSpots[s_iBarrageSpots], g_fSigWindups[Sig_Barrage]);
		s_iBarrageSpots++;
		PrintCenterText(victim, "%s called rockets on your spot! Move!", title);
		EmitSoundToClient(victim, SIG_SOUND_BEEP);
	}
}

/** Banner Barrage, the strike: each target within SIG_BARRAGE_RADIUS of a marked spot takes 30% max health, once. */
void Sig_DoBarrage(int client)
{
	float target[3];
	for (int s = 0; s < s_iBarrageSpots; s++)
	{
		Titan_CreateParticleAt("ExplosionCore_MidAir", s_fBarrageSpots[s], 2.0);
		EmitAmbientSound(SIG_SOUND_BLAST, s_fBarrageSpots[s]);
	}
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (!Sig_IsTarget(client, victim))
		{
			continue;
		}
		GetClientAbsOrigin(victim, target);
		for (int s = 0; s < s_iBarrageSpots; s++)
		{
			if (GetVectorDistance(target, s_fBarrageSpots[s]) <= SIG_BARRAGE_RADIUS)
			{
				Sig_Hurt(client, victim, 0.30, DMG_BLAST);
				break;
			}
		}
	}
	s_iBarrageSpots = 0;
	g_iSigTargetCount = 0;
}
