// titan-consumables: the Hot Potato (titantf/titan#935). A ticking potato (a
// stock burning particle on the head and a beep every second) lands on a
// random living human on RED or BLU: never the user unless nobody else is
// alive, never a spectator or a bot. Hitting another living human passes it
// on (POTATO_PASS_GRACE seconds after the last pass, so it cannot bounce back
// at once). After POTATO_FUSE seconds whoever holds it goes off in a blast of
// confetti with a party horn (party.sp's particle and sound): looks and sounds
// only, nobody takes damage. A holder who dies, leaves or goes to spectate
// hands it to another random player; with nobody left it fizzles out. One
// potato per server at a time. Refused (not spent) while one ticks, with
// nobody alive to catch it and during the server cooldown
// (titan_consumables_hotpotato_cooldown, from the last toss). Ends with the
// map. Off in MvM, Attack on Teufort and Dodgeball (Slots_ModeAllows).

#define POTATO_FUSE 30
#define POTATO_PASS_GRACE 1.0
#define POTATO_MARKER "superrare_burning1"
#define POTATO_BEEP "player/cyoa_pda_beep8.wav"

static int s_iPotatoHolder;      // userid of the holder (0 = no potato)
static int s_iPotatoParticle = INVALID_ENT_REFERENCE;
static int s_iPotatoLeft;        // seconds until it goes off
static int s_iPotatoPasses;
static float s_flPotatoPassedAt; // GetEngineTime() of the last pass
static int s_iPotatoAt;          // GetTime() of the last toss (0 = never)
static int s_iPotatoSerial;      // ticks only the potato its timer was made for

void Potato_Init()
{
	HookEvent("player_hurt", Event_PotatoHurt);
}

/** Runs on every map start (Globals_OnMapStart): the potato ends with the map. */
void Potato_Precache()
{
	s_iPotatoHolder = 0;
	s_iPotatoParticle = INVALID_ENT_REFERENCE;
	s_iPotatoSerial++;
	PrecacheSound(POTATO_BEEP);
	Titan_PrecacheParticle(POTATO_MARKER);
}

/** May hold the potato: a living human on RED or BLU. */
static bool Potato_CanHold(int client)
{
	return Cons_IsHuman(client) && IsPlayerAlive(client) && GetClientTeam(client) >= 2;
}

/** A random player who may hold it, other than `skip`; `skip` itself when nobody else may. 0 = nobody. */
static int Potato_Pick(int skip)
{
	int players[MAXPLAYERS + 1];
	int count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i != skip && Potato_CanHold(i))
		{
			players[count++] = i;
		}
	}
	if (count > 0)
	{
		return players[GetRandomInt(0, count - 1)];
	}
	return Potato_CanHold(skip) ? skip : 0;
}

static bool Potato_Ticking()
{
	return s_iPotatoHolder != 0;
}

/** Refusals before the consume: the Hot Potato is not spent. */
bool Potato_CheckUsable(int client)
{
	if (Potato_Ticking())
	{
		Titan_PrintPlain(client, "\x07FF4040A Hot Potato is already ticking. The item was not consumed.");
	}
	else if (Cons_CooldownLeft(s_iPotatoAt, g_cvHotPotatoCooldown) > 0)
	{
		Cons_PrintCooldown(client, "Hot Potato", Cons_CooldownLeft(s_iPotatoAt, g_cvHotPotatoCooldown));
	}
	else if (Potato_Pick(client) == 0)
	{
		Titan_PrintPlain(client, "\x07FF4040Nobody is alive to catch a Hot Potato. The item was not consumed.");
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: the potato lands on a random player. False = refund. */
bool Potato_Apply(int client)
{
	if (Potato_Ticking() || Cons_CooldownLeft(s_iPotatoAt, g_cvHotPotatoCooldown) > 0)
	{
		return false;
	}
	int holder = Potato_Pick(client);
	if (holder == 0)
	{
		return false;
	}
	s_iPotatoAt = GetTime();
	s_iPotatoLeft = POTATO_FUSE;
	s_iPotatoPasses = 0;
	s_iPotatoSerial++;
	Potato_Give(holder);
	CreateTimer(1.0, Timer_PotatoTick, s_iPotatoSerial, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	char name[TITAN_CHAT_NAME_BYTES], target[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	TitanChat_StyledName(holder, target, sizeof(target));
	Titan_PrintPlainAll("%s tossed a \x07FF8C00Hot Potato\x01 to %s! Hit someone to pass it on before it goes off in %d seconds.",
		name, target, POTATO_FUSE);
	LogMessage("Hot Potato: %L tossed it to %L", client, holder);
	return true;
}

/** `holder` gets the potato: the marker moves to their head. */
static void Potato_Give(int holder)
{
	Potato_RemoveMarker();
	s_iPotatoHolder = GetClientUserId(holder);
	s_flPotatoPassedAt = GetEngineTime();
	int particle = Titan_AttachParticle(holder, POTATO_MARKER, 0.0, "head");
	s_iPotatoParticle = particle == -1 ? INVALID_ENT_REFERENCE : EntIndexToEntRef(particle);
	EmitSoundToAll(POTATO_BEEP, holder);
	PrintHintText(holder, "You have the Hot Potato! Hit someone to pass it on. %d s", s_iPotatoLeft);
}

static void Potato_RemoveMarker()
{
	int particle = EntRefToEntIndex(s_iPotatoParticle);
	s_iPotatoParticle = INVALID_ENT_REFERENCE;
	if (particle > MaxClients)
	{
		RemoveEntity(particle);
	}
}

/** player_hurt: the holder hit another player who may hold it. */
public void Event_PotatoHurt(Event event, const char[] name, bool dontBroadcast)
{
	if (!Potato_Ticking() || event.GetInt("attacker") != s_iPotatoHolder
		|| GetEngineTime() - s_flPotatoPassedAt < POTATO_PASS_GRACE)
	{
		return;
	}
	int from = GetClientOfUserId(s_iPotatoHolder);
	int to = GetClientOfUserId(event.GetInt("userid"));
	if (to == from || !Potato_CanHold(to))
	{
		return;
	}
	s_iPotatoPasses++;
	Potato_Give(to);
	if (Cons_IsHuman(from))
	{
		PrintHintText(from, "You passed the Hot Potato to %N!", to);
	}
}

public Action Timer_PotatoTick(Handle timer, int serial)
{
	if (serial != s_iPotatoSerial || !Potato_Ticking())
	{
		return Plugin_Stop;
	}
	int holder = GetClientOfUserId(s_iPotatoHolder);
	if (!Potato_CanHold(holder))
	{
		int next = Potato_Pick(holder);
		if (next == 0)
		{
			Potato_End();
			Titan_PrintPlainAll("The \x07FF8C00Hot Potato\x01 fizzled out: nobody was left to hold it.");
			LogMessage("Hot Potato: fizzled out after %d passes (nobody left to hold it)", s_iPotatoPasses);
			return Plugin_Stop;
		}
		s_iPotatoPasses++;
		Potato_Give(next);
		holder = next;
	}
	s_iPotatoLeft--;
	if (s_iPotatoLeft > 0)
	{
		EmitSoundToAll(POTATO_BEEP, holder);
		PrintHintText(holder, "You have the Hot Potato! Hit someone to pass it on. %d s", s_iPotatoLeft);
		return Plugin_Continue;
	}
	Potato_End();
	float pos[3];
	GetClientAbsOrigin(holder, pos);
	pos[2] += 40.0;
	Cons_Particle(pos, PARTY_CONFETTI, 3.0);
	EmitGameSoundToAll(PARTY_HORN, holder);
	PrintHintText(holder, "The Hot Potato went off on you!");
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(holder, name, sizeof(name));
	Titan_PrintPlainAll("The \x07FF8C00Hot Potato\x01 went off on %s in a blast of confetti!", name);
	LogMessage("Hot Potato: went off on %L after %d passes", holder, s_iPotatoPasses);
	return Plugin_Stop;
}

static void Potato_End()
{
	Potato_RemoveMarker();
	s_iPotatoHolder = 0;
	s_iPotatoSerial++;
}
