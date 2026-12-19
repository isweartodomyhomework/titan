// Natives of titan-seasonal (docs/game/ARCHITECTURE.md §10.1 "titan-seasonal").
// The Weather Machine consumable of titan-consumables (titantf/titan#1064)
// makes the winter snow (titan-seasonal/winter.sp) fall for the rest of the map.
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard calls
// with GetFeatureStatus(FeatureType_Native, "TitanSeasonal_StartSnow").
#if defined _titan_seasonal_included
 #endinput
#endif
#define _titan_seasonal_included

#define TITAN_SEASONAL_LIBRARY "titan-seasonal"

/**
 * Make it snow on this server until the map ends (flakes only, any time of
 * year, players who turned `snow` off keep it off, no snow indoors). False
 * when it already snows (Christmas or an earlier call this map) or there is
 * no room for more entities.
 */
native bool TitanSeasonal_StartSnow();

/** True while the snow falls on this map (Christmas phase 2 or TitanSeasonal_StartSnow). */
native bool TitanSeasonal_IsSnowing();

public SharedPlugin __pl_titan_seasonal =
{
	name = TITAN_SEASONAL_LIBRARY,
	file = "titan-seasonal.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_seasonal_SetNTVOptional()
{
	MarkNativeAsOptional("TitanSeasonal_StartSnow");
	MarkNativeAsOptional("TitanSeasonal_IsSnowing");
}
#endif
