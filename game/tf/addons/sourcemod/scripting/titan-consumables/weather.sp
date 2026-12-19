// titan-consumables: the Weather Machine (titantf/titan#1064). It snows on
// the server for the rest of the map: titan-seasonal's winter snow
// (TitanSeasonal_StartSnow, winter.sp: stock particle/snow.vmt flakes, none
// indoors, entity limit respected, the players' `snow` opt-out kept), any time
// of year. One per map; refused (not spent) while it already snows (another
// Weather Machine or the Christmas snow) or when titan-seasonal is not loaded.
// Off in MvM, Attack on Teufort and Dodgeball (Slots_ModeAllows).

static bool s_bWeatherUsed; // one per map

void Weather_OnMapStart()
{
	s_bWeatherUsed = false;
}

/** titan-seasonal is loaded and has the snow natives. */
static bool Weather_SnowOn()
{
	return GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartSnow") == FeatureStatus_Available
		&& GetFeatureStatus(FeatureType_Native, "TitanSeasonal_IsSnowing") == FeatureStatus_Available;
}

/** Refusals before the consume: the Weather Machine is not spent. */
bool Weather_CheckUsable(int client)
{
	if (!Weather_SnowOn())
	{
		Titan_PrintPlain(client, "\x07FF4040The weather cannot be changed on this server. The item was not consumed.");
	}
	else if (s_bWeatherUsed || TitanSeasonal_IsSnowing())
	{
		Titan_PrintPlain(client, "\x07FF4040It is already snowing on this map. The item was not consumed.");
	}
	else
	{
		return true;
	}
	return false;
}

/** Applied consume: snow until the map ends. False = refund. */
bool Weather_Apply(int client)
{
	if (s_bWeatherUsed || !Weather_SnowOn() || !TitanSeasonal_StartSnow())
	{
		return false;
	}
	s_bWeatherUsed = true;
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x0700AA4CWeather Machine\x01: snow for the rest of the map!", name);
	LogMessage("Weather Machine: %L made it snow for the rest of the map", client);
	return true;
}
