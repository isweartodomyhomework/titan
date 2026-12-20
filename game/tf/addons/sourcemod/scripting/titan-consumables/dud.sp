// titan-consumables: the Dud Nuke (titantf/titan#1063). The full Nuke
// warning of nuke.sp (Nuke_Warn: centre text, siren, shake, marker), then,
// where the blast would be, confetti and a party horn instead. Nobody takes
// damage. It shares the Nuke's server cooldown both ways
// (titan_consumables_nuke_cooldown): a dud blocks a real Nuke and the other way
// round. Unlike the real Nuke, off in MvM, Attack on Teufort and Dodgeball
// (Slots_ModeAllows). Uses the Party Popper's stock particle and sound (party.sp).
// Until it lands everyone is told a Nuke was used, never a Dud Nuke
// (Dud_PublicItem): only the "nuke was a dud" call-out gives the joke away.

#define DUD_CONFETTI_SPREAD 120.0

/** Runs on every map start (Globals_OnMapStart); the Party Popper precaches the same. */
void Dud_Precache()
{
	PrecacheScriptSound(PARTY_HORN);
	Titan_PrecacheParticle(PARTY_CONFETTI);
}

/** The live Nuke's rarity (Corrupted); the Dud Nuke is Epic, so its colour would give it away. */
#define DUD_NUKE_PUBLIC_QUALITY "Corrupted"

/**
 * The item name and rarity of the "<player> has consumed: <item>" line of `fn`,
 * in place: a Dud Nuke reads as a Nuke in the Nuke's colour, so neither its
 * name nor its colour spoils the joke.
 */
void Dud_PublicItem(const char[] fn, char[] name, int nameLen, char[] quality, int qualityLen)
{
	if (StrEqual(fn, "Item_DudNuke"))
	{
		strcopy(name, nameLen, "Nuke");
		strcopy(quality, qualityLen, DUD_NUKE_PUBLIC_QUALITY);
	}
}

/** Applied consume: the warning now, the dud lands NUKE_DELAY seconds later. False = refund. */
bool World_DudNuke(int client)
{
	if (Nuke_CooldownLeft() > 0)
	{
		Nuke_PrintCooldown(client); // a nuke launched while this consume was in flight: refunded
		return false;
	}
	float pos[3];
	if (!Cons_AimPoint(client, pos))
	{
		Titan_PrintToChat(client, "This is not a valid spawn point.");
		return false;
	}
	Nuke_Warn(client, pos);
	Nuke_MarkLaunched();
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	DataPack pack;
	CreateDataTimer(NUKE_DELAY, Timer_DudLands, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteFloat(pos[0]);
	pack.WriteFloat(pos[1]);
	pack.WriteFloat(pos[2]);
	pack.WriteString(name); // styled now: the call-out still names them if they leave
	LogMessage("Dud Nuke: %L launched a dud nuke at %.0f %.0f %.0f", client, pos[0], pos[1], pos[2]);
	return true;
}

public Action Timer_DudLands(Handle timer, DataPack pack)
{
	pack.Reset();
	float pos[3], burst[3];
	pos[0] = pack.ReadFloat();
	pos[1] = pack.ReadFloat();
	pos[2] = pack.ReadFloat();
	char name[TITAN_CHAT_NAME_BYTES];
	pack.ReadString(name, sizeof(name));

	if (Cons_CanSpawnEntity())
	{
		Cons_Particle(pos, PARTY_CONFETTI, 4.0);
		for (int i = 0; i < 4; i++)
		{
			burst = pos;
			burst[0] += GetRandomFloat(-DUD_CONFETTI_SPREAD, DUD_CONFETTI_SPREAD);
			burst[1] += GetRandomFloat(-DUD_CONFETTI_SPREAD, DUD_CONFETTI_SPREAD);
			burst[2] += GetRandomFloat(20.0, 80.0);
			Cons_Particle(burst, PARTY_CONFETTI, 4.0);
		}
	}
	EmitGameSoundToAll(PARTY_HORN, SOUND_FROM_WORLD, SND_NOFLAGS, -1, pos);
	Titan_PrintPlainAll("%s's nuke was a dud!", name);
	LogMessage("Dud Nuke: the dud landed at %.0f %.0f %.0f (confetti, no damage)", pos[0], pos[1], pos[2]);
	return Plugin_Stop;
}
