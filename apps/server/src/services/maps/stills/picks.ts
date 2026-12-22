// Hand picks of the map stills backfill (titantf/titan#969), like Renown's
// tools/map-stills.json: for a map whose automatic choice shows a logo, text
// or a wave chart, or picks the wrong Workshop item. Keys are lower-case BSP
// names. A value is (rules.ts `parsePick`):
// - a number: that screenshot of the map's Workshop page (1 is the first)
// - "workshop:<id>" or "workshop:<id>#<n>": that Workshop item (and screenshot)
// - "wiki:<file>": that picture of the TF2 Wiki (.jpg or .png)
// - "capture": titan's own in-game capture, scripts/game/mapshot/covers/<map>.webp
//   (the mapshot rig, #803), for maps with no Workshop or Wiki picture
// - "skip": no scraped picture (staff upload one instead)
// Renown's other picks (its own background pictures, "render") have no
// counterpart here: the 3D render is parked.

export const STILL_PICKS: Readonly<Record<string, number | string>> = {
	mvm_airdrop_rc3: "capture",
	mvm_citytower: "capture",
	mvm_decooooooooooooooy_vs: "capture",
	mvm_dragons_peak_a7: "capture",
	mvm_hellgate: "capture",
	mvm_isolation_rc3: "wiki:Mvm_isolation_rc1_01.jpg",
	mvm_lotofdamage: "capture",
	mvm_origins: "capture",
	mvm_roughneck: "capture",
	mvm_sanctum_fortress_a5: "capture",
	mvm_stratosphere_a2: "capture",
	mvm_superdespacito2turbo: "capture",
	mvm_teien_rc6: "capture",
	mvm_temple_of_mann_v2: "capture",
	mvm_trainnco_final: "capture",
	mvm_vindemine_a2: "capture",
	mvm_warehouse_v2_03_d: "capture",
};
