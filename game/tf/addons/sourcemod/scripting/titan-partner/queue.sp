// titan-partner: the report queue and the signed upload.
//
// Every report is a file in addons/sourcemod/data/titan-partner/ (named
// r<unix time>-<port>-<random>.json) until the API took it: written first,
// sent oldest first one at a time, deleted on 200 (paid, or already paid) or
// 400 (refused for good). Anything else keeps it and backs off (30 s doubling
// to 30 min; 10 min on 401/403). The API pays a report once, so a retry after
// a lost answer is safe. Reports older than about 72 hours are dropped (the
// API refuses them too).

#define QUEUE_MAX_AGE 258000
#define PAYLOAD_MAX 48000

static char g_sQueueDir[PLATFORM_MAX_PATH];
static char g_sInFlight[PLATFORM_MAX_PATH];
static bool g_bInFlight;
static int g_iNextTry;
static int g_iBackoff;
static int g_iLastStatus = -1;
/** The report text: built by Report_Build, read back by Queue_Flush. */
char g_sPayload[PAYLOAD_MAX];

void Queue_Init()
{
	BuildPath(Path_SM, g_sQueueDir, sizeof(g_sQueueDir), "data/titan-partner");
	if (!DirExists(g_sQueueDir)
		&& !CreateDirectory(g_sQueueDir, FPERM_U_READ | FPERM_U_WRITE | FPERM_U_EXEC | FPERM_G_READ | FPERM_G_EXEC | FPERM_O_READ | FPERM_O_EXEC))
	{
		LogError("Could not create the report queue folder %s", g_sQueueDir);
	}
}

int Queue_LastStatus()
{
	return g_iLastStatus;
}

int Queue_NextTryIn()
{
	int left = g_iNextTry - GetTime();
	return left > 0 ? left : 0;
}

void Queue_Write(const char[] id, const char[] payload)
{
	char path[PLATFORM_MAX_PATH];
	Format(path, sizeof(path), "%s/%s.json", g_sQueueDir, id);
	File file = OpenFile(path, "w");
	if (file == null)
	{
		LogError("Could not write the report file %s", path);
		return;
	}
	file.WriteString(payload, true);
	delete file;
}

/** Number of queued reports; the oldest one's file name into `oldest`. Drops expired ones. */
int Queue_Scan(char[] oldest, int maxlen)
{
	oldest[0] = '\0';
	DirectoryListing dir = OpenDirectory(g_sQueueDir);
	if (dir == null)
	{
		return 0;
	}
	int count = 0;
	int now = GetTime();
	char entry[PLATFORM_MAX_PATH];
	char path[PLATFORM_MAX_PATH];
	FileType type;
	while (dir.GetNext(entry, sizeof(entry), type))
	{
		if (type != FileType_File || entry[0] != 'r' || StrContains(entry, ".json") == -1)
		{
			continue;
		}
		int at = StringToInt(entry[1]);
		if (at <= 0 || now - at > QUEUE_MAX_AGE)
		{
			Format(path, sizeof(path), "%s/%s", g_sQueueDir, entry);
			DeleteFile(path);
			LogMessage("Dropped report %s: older than 72 hours", entry);
			continue;
		}
		count++;
		if (oldest[0] == '\0' || strcmp(entry, oldest) < 0)
		{
			strcopy(oldest, maxlen, entry);
		}
	}
	delete dir;
	return count;
}

static void Queue_Backoff(int minimum)
{
	g_iBackoff = g_iBackoff == 0 ? 30 : g_iBackoff * 2;
	if (g_iBackoff > 1800)
	{
		g_iBackoff = 1800;
	}
	if (g_iBackoff < minimum)
	{
		g_iBackoff = minimum;
	}
	g_iNextTry = GetTime() + g_iBackoff;
}

/** Sends the oldest queued report when nothing is on the way and the backoff has passed. */
void Queue_Flush()
{
	if (g_bInFlight || !g_bKeyOk || GetTime() < g_iNextTry)
	{
		return;
	}
	char name[PLATFORM_MAX_PATH];
	if (Queue_Scan(name, sizeof(name)) == 0)
	{
		return;
	}
	Format(g_sInFlight, sizeof(g_sInFlight), "%s/%s", g_sQueueDir, name);
	File file = OpenFile(g_sInFlight, "r");
	if (file == null)
	{
		Queue_Backoff(0);
		return;
	}
	int read = file.ReadString(g_sPayload, sizeof(g_sPayload), -1);
	delete file;
	if (read <= 0)
	{
		LogError("Dropped unreadable report %s", name);
		DeleteFile(g_sInFlight);
		return;
	}

	char timestamp[16];
	IntToString(GetTime(), timestamp, sizeof(timestamp));
	char payloadHash[65];
	Sha256Hex(g_sPayload, strlen(g_sPayload), payloadHash, sizeof(payloadHash));
	char canonical[192];
	Format(canonical, sizeof(canonical), "titan-partner-v1\n%s\n%s\n%s", g_sPartnerId, timestamp, payloadHash);
	char signature[65];
	HmacSha256Hex(g_sKeyHash, canonical, signature, sizeof(signature));

	char url[256];
	g_cvUrl.GetString(url, sizeof(url));
	HTTPRequest request = new HTTPRequest(url);
	request.SetHeader("Authorization", "Bearer tpk_%s", g_sPartnerId);
	request.SetHeader("x-titan-timestamp", "%s", timestamp);
	request.SetHeader("x-titan-signature", "%s", signature);
	request.Timeout = 20;
	JSONObject body = new JSONObject();
	body.SetString("payload", g_sPayload);
	g_bInFlight = true;
	request.Post(body, OnReportResponse);
	delete body;
}

static bool IsJson(HTTPResponse response)
{
	char contentType[96];
	return response.GetHeader("Content-Type", contentType, sizeof(contentType))
		&& StrContains(contentType, "json", false) != -1;
}

public void OnReportResponse(HTTPResponse response, any value, const char[] error)
{
	g_bInFlight = false;
	if (error[0] != '\0')
	{
		if (g_iLastStatus != 0)
		{
			LogError("titan.tf did not answer (%s): reports stay queued", error);
		}
		g_iLastStatus = 0;
		Queue_Backoff(0);
		return;
	}
	int status = view_as<int>(response.Status);
	bool changed = status != g_iLastStatus;
	g_iLastStatus = status;
	if (status == 200)
	{
		if (IsJson(response))
		{
			Report_Notify(view_as<JSONObject>(response.Data));
		}
		DeleteFile(g_sInFlight);
		g_iBackoff = 0;
		g_iNextTry = 0;
		return;
	}
	if (status == 400)
	{
		LogError("titan.tf refused report %s (400): dropped", g_sInFlight);
		DeleteFile(g_sInFlight);
		return;
	}
	if (changed && status == 401)
	{
		LogError("titan.tf did not accept the partner key (401): check titan_partner_key and the server clock");
	}
	else if (changed && status == 403)
	{
		LogMessage("This partner server is paused on titan.tf (403): reports stay queued");
	}
	else if (changed)
	{
		LogError("titan.tf answered %d: reports stay queued", status);
	}
	Queue_Backoff(status == 401 || status == 403 ? 600 : 0);
}
