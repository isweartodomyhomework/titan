// titan-mvm: the Civilian of an Escort run (#1095, Renown escort.inc and escort_courier.inc). A
// RED bot dressed as the Civilian from titan's content pack (titan_mvm_escort_model, as the
// side-quests of #865); without the model on the server Escort is not offered. It starts with
// 8 s of Uber, stands still for its head start and then walks the route while a defender is close.
// One hit takes at most titan_mvm_run_hit_cap (a share) of its health, so x1000 robots cannot
// one-shot it; it is lost when it dies.

#define CIVILIAN_NAME "Civilian"
#define CIVILIAN_SPEED 150.0
#define CIVILIAN_REACH 64.0       // a waypoint is reached this close (flat)
#define CIVILIAN_GOAL 96.0        // the goal is reached this close
#define CIVILIAN_JUMP_AFTER 2.0   // seconds without progress before it jumps
#define CIVILIAN_UNSTICK_AFTER 4.0
#define CIVILIAN_MATERIALS "materials/models/player/civilian_vip"

static const char g_sCivilianModelExt[][] = { ".mdl", ".vvd", ".phy", ".dx80.vtx", ".dx90.vtx", ".sw.vtx" };
static bool g_bCivilianModel;
static int g_iCivilian;            // userid, 0 when there is none
static int g_iCivilianHealth;
static int g_iCivilianWaypoint;
static int g_iCivilianLeg;
static int g_iCivilianLegEnd[RUN_LEGS];
static bool g_bCivilianWalking;
static float g_fCivilianWalkAt;
static float g_fCivilianBest;      // closest it came to the waypoint
static float g_fCivilianProgressAt;

/** OnConfigsExecuted: the model is there (and sent to players), or Escort is not offered. */
void Civilian_CheckModel()
{
	char model[PLATFORM_MAX_PATH];
	g_cvRunModel.GetString(model, sizeof(model));
	g_bCivilianModel = model[0] != '\0' && FileExists(model, true);
	if (!g_bCivilianModel)
	{
		LogMessage("titan-mvm: no Civilian model (%s): Escort is not offered", model);
		return;
	}
	char base[PLATFORM_MAX_PATH], file[PLATFORM_MAX_PATH];
	strcopy(base, sizeof(base), model);
	ReplaceString(base, sizeof(base), ".mdl", "", false);
	for (int i = 0; i < sizeof(g_sCivilianModelExt); i++)
	{
		FormatEx(file, sizeof(file), "%s%s", base, g_sCivilianModelExt[i]);
		if (FileExists(file, true))
		{
			AddFileToDownloadsTable(file);
		}
	}
	Civilian_AddFolder(CIVILIAN_MATERIALS, 2);
	PrecacheModel(model, true);
}

static void Civilian_AddFolder(const char[] folder, int depth)
{
	DirectoryListing dir = OpenDirectory(folder, true);
	if (dir == null)
	{
		return;
	}
	char name[PLATFORM_MAX_PATH], path[PLATFORM_MAX_PATH];
	FileType type;
	while (dir.GetNext(name, sizeof(name), type))
	{
		if (name[0] == '.')
		{
			continue;
		}
		FormatEx(path, sizeof(path), "%s/%s", folder, name);
		if (type == FileType_File)
		{
			AddFileToDownloadsTable(path);
		}
		else if (type == FileType_Directory && depth > 0)
		{
			Civilian_AddFolder(path, depth - 1);
		}
	}
	delete dir;
}

bool Civilian_HasModel()
{
	return g_bCivilianModel;
}

int Civilian_Client()
{
	return g_iCivilian == 0 ? 0 : GetClientOfUserId(g_iCivilian);
}

bool Civilian_Is(int client)
{
	return client > 0 && client == Civilian_Client();
}

/** The wave started: the Civilian stands at the start of the route. */
bool Civilian_Start()
{
	float length = Route_Plan();
	if (length < RUN_ROUTE_MIN || !g_bCivilianModel)
	{
		return false;
	}
	int bot = CreateFakeClient(CIVILIAN_NAME);
	if (bot <= 0 || bot > MaxClients)
	{
		return false;
	}
	ChangeClientTeam(bot, view_as<int>(TFTeam_Red));
	TF2_SetPlayerClass(bot, TFClass_Engineer, false, true);
	TF2_RespawnPlayer(bot);
	TF2_RemoveAllWeapons(bot);
	char model[PLATFORM_MAX_PATH];
	g_cvRunModel.GetString(model, sizeof(model));
	SetVariantString(model);
	AcceptEntityInput(bot, "SetCustomModel");
	if (HasEntProp(bot, Prop_Send, "m_bUseClassAnimations"))
	{
		SetEntProp(bot, Prop_Send, "m_bUseClassAnimations", 1);
	}
	char scale[16];
	FormatEx(scale, sizeof(scale), "%.2f 0", RUN_CIVILIAN_SCALE);
	SetVariantString(scale);
	AcceptEntityInput(bot, "SetModelScale");
	float start[3], zero[3];
	Route_Point(0, start);
	TeleportEntity(bot, start, NULL_VECTOR, zero);
	g_iCivilianHealth = Run_CivilianHealth(Scale_Defenders(), Scale_X1000Damage());
	char code[96];
	FormatEx(code, sizeof(code), "self.AddCustomAttribute(\"max health additive bonus\", %d, -1)", g_iCivilianHealth - RUN_CLASS_HEALTH);
	SetVariantString(code);
	AcceptEntityInput(bot, "RunScriptCode");
	SetEntProp(bot, Prop_Data, "m_iMaxHealth", g_iCivilianHealth);
	SetEntityHealth(bot, g_iCivilianHealth);
	if (HasEntProp(bot, Prop_Send, "m_bGlowEnabled"))
	{
		SetEntProp(bot, Prop_Send, "m_bGlowEnabled", 1);
	}
	float uber = Run_StartUber(RUN_HEAD_START);
	TF2_AddCondition(bot, TFCond_UberchargedCanteen, uber);
	SDKHook(bot, SDKHook_OnTakeDamageAlive, Civilian_OnTakeDamage);
	g_iCivilian = GetClientUserId(bot);
	g_iCivilianWaypoint = 1;
	g_iCivilianLeg = 0;
	for (int leg = 0; leg < RUN_LEGS; leg++)
	{
		g_iCivilianLegEnd[leg] = Route_IndexAt(Run_MarkAt(length, leg, RUN_LEGS, 0.0));
	}
	g_bCivilianWalking = false;
	g_fCivilianWalkAt = GetGameTime() + RUN_HEAD_START;
	g_fCivilianBest = 1.0e9;
	g_fCivilianProgressAt = g_fCivilianWalkAt;
	float goal[3];
	Route_Point(Route_Points() - 1, goal);
	Route_Annotate(0, start, bot, "Escort the Civilian", 9999.0);
	Route_Annotate(1, goal, 0, "Civilian goal", 9999.0);
	LogMessage("titan-mvm: the Civilian starts with %.0f s of Uber, %d HP, route %.0f units", uber, g_iCivilianHealth, length);
	return true;
}

public Action Civilian_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	float capped = Run_CapHit(damage, g_iCivilianHealth, g_cvRunHitCap.FloatValue);
	if (capped == damage)
	{
		return Plugin_Continue;
	}
	damage = capped;
	return Plugin_Changed;
}

/** Every run tick: walks while a living defender is close, counts the legs. */
void Civilian_Tick()
{
	int bot = Civilian_Client();
	if (bot == 0 || !IsPlayerAlive(bot))
	{
		Run_End(false, "the Civilian is down");
		return;
	}
	g_bCivilianWalking = GetGameTime() >= g_fCivilianWalkAt && Civilian_Followed(bot);
	if (g_iCivilianWaypoint < g_iCivilianLegEnd[g_iCivilianLeg])
	{
		return;
	}
	if (g_iCivilianLeg == RUN_LEGS - 1)
	{
		float pos[3], goal[3];
		GetClientAbsOrigin(bot, pos);
		Route_Point(Route_Points() - 1, goal);
		if (GetVectorDistance(pos, goal) <= CIVILIAN_GOAL)
		{
			Run_End(true, "the Civilian reached the robots' side");
		}
		return;
	}
	g_iCivilianLeg++;
	char text[96];
	FormatEx(text, sizeof(text), "The Civilian made it through leg %d of %d.", g_iCivilianLeg, RUN_LEGS);
	Run_Step(text);
}

/** A living defender within RUN_FOLLOW_RADIUS. */
static bool Civilian_Followed(int bot)
{
	float pos[3], other[3];
	GetClientAbsOrigin(bot, pos);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Mvm_IsHuman(client) && IsPlayerAlive(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red))
		{
			GetClientAbsOrigin(client, other);
			if (GetVectorDistance(pos, other) <= RUN_FOLLOW_RADIUS)
			{
				return true;
			}
		}
	}
	return false;
}

void Civilian_State(char[] state, int maxlen)
{
	int bot = Civilian_Client();
	int health = bot != 0 && IsPlayerAlive(bot) ? GetClientHealth(bot) : 0;
	if (GetGameTime() < g_fCivilianWalkAt)
	{
		FormatEx(state, maxlen, "Civilian %d HP · sets off in %d s", health, RoundToCeil(g_fCivilianWalkAt - GetGameTime()));
	}
	else if (!g_bCivilianWalking)
	{
		FormatEx(state, maxlen, "Civilian %d HP · waits for a defender", health);
	}
	else
	{
		FormatEx(state, maxlen, "Civilian %d HP · leg %d of %d", health, g_iCivilianLeg + 1, RUN_LEGS);
	}
}

/** OnPlayerRunCmd: walks the Civilian toward its next waypoint. */
Action Civilian_RunCmd(int client, int &buttons, float vel[3], float angles[3])
{
	if (g_RunPhase != RunPhase_Live || !Civilian_Is(client) || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	vel[0] = 0.0;
	vel[1] = 0.0;
	vel[2] = 0.0;
	buttons = 0;
	if (!g_bCivilianWalking)
	{
		return Plugin_Changed;
	}
	float pos[3], target[3], dir[3];
	GetClientAbsOrigin(client, pos);
	int last = Route_Points() - 1;
	Route_Point(g_iCivilianWaypoint, target);
	float flat = SquareRoot(Pow(target[0] - pos[0], 2.0) + Pow(target[1] - pos[1], 2.0));
	if (flat <= CIVILIAN_REACH && g_iCivilianWaypoint < last)
	{
		g_iCivilianWaypoint++;
		g_fCivilianBest = 1.0e9;
		g_fCivilianProgressAt = GetGameTime();
		Route_Point(g_iCivilianWaypoint, target);
	}
	else if (g_iCivilianWaypoint == last && flat <= CIVILIAN_GOAL * 0.5)
	{
		return Plugin_Changed;
	}
	if (flat < g_fCivilianBest - 16.0)
	{
		g_fCivilianBest = flat;
		g_fCivilianProgressAt = GetGameTime();
	}
	float stuck = GetGameTime() - g_fCivilianProgressAt;
	if (stuck >= CIVILIAN_UNSTICK_AFTER)
	{
		float zero[3];
		target[2] += 16.0;
		TeleportEntity(client, target, NULL_VECTOR, zero);
		g_fCivilianBest = 1.0e9;
		g_fCivilianProgressAt = GetGameTime();
		return Plugin_Changed;
	}
	if (stuck >= CIVILIAN_JUMP_AFTER)
	{
		buttons |= IN_JUMP;
	}
	SubtractVectors(target, pos, dir);
	GetVectorAngles(dir, angles);
	angles[0] = 0.0;
	TeleportEntity(client, NULL_VECTOR, angles, NULL_VECTOR);
	vel[0] = CIVILIAN_SPEED;
	return Plugin_Changed;
}

/** The Civilian goes (end of the run, map change, plugin end). */
void Civilian_Stop()
{
	int bot = Civilian_Client();
	g_iCivilian = 0;
	g_bCivilianWalking = false;
	if (bot != 0 && IsClientInGame(bot))
	{
		KickClient(bot, "The Escort run is over");
	}
}

/** The Civilian left without the plugin kicking it: the run is lost. */
void Civilian_OnDisconnect(int client)
{
	if (Civilian_Is(client))
	{
		g_iCivilian = 0;
		if (g_RunPhase == RunPhase_Live)
		{
			Run_End(false, "the Civilian left");
		}
	}
}
