// titan-consumables: the Party Popper (titantf/titan#1051). For the rest of
// the map every kill bursts into confetti with a party horn, like TF2's
// birthday mode, with stock particles and sounds only (nothing to download).
// Suicides and Dead Ringer feigns do not count. One party per map; normal
// modes only (Slots_ModeAllows).

#define PARTY_DEADRINGER 32 // TF_DEATHFLAG_DEADRINGER
#define PARTY_CONFETTI "bday_confetti"
#define PARTY_HORN "Game.HappyBirthdayNoiseMaker"
#define PARTY_SONG "Game.HappyBirthday"

static bool s_bParty;

/** Runs on every map start (Globals_OnMapStart): the party ends with the map. */
void Party_Precache()
{
	s_bParty = false;
	PrecacheScriptSound(PARTY_HORN);
	PrecacheScriptSound(PARTY_SONG);
	Titan_PrecacheParticle(PARTY_CONFETTI);
}

/** Refusals before the consume: the popper is not spent. */
bool Party_CheckUsable(int client)
{
	if (s_bParty)
	{
		Titan_PrintPlain(client, "\x07FF4040The party is already on for this map. The item was not consumed.");
		return false;
	}
	return true;
}

/** Applied consume: the party starts. False = refund. */
bool Party_Apply(int client)
{
	if (s_bParty)
	{
		return false;
	}
	s_bParty = true;
	EmitGameSoundToAll(PARTY_SONG);
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s popped a \x07FF69B4Party Popper\x01: confetti on every kill for the rest of the map!", name);
	LogMessage("Party Popper: %L started the party for the rest of the map", client);
	return true;
}

/** player_death: confetti and a party horn where a real kill happened. */
void Party_OnPlayerDeath(Event event)
{
	if (!s_bParty || (event.GetInt("death_flags") & PARTY_DEADRINGER))
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (!Cons_IsValid(victim) || !Cons_IsValid(attacker) || attacker == victim)
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(victim, pos);
	pos[2] += 40.0;
	if (Cons_CanSpawnEntity())
	{
		Cons_Particle(pos, PARTY_CONFETTI, 3.0);
	}
	EmitGameSoundToAll(PARTY_HORN, SOUND_FROM_WORLD, SND_NOFLAGS, -1, pos);
}
