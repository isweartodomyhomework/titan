// Hand picks of the map stills backfill (titantf/titan#969), like Renown's
// tools/map-stills.json: for a map whose automatic choice shows a logo, text
// or a wave chart, or picks the wrong Workshop item. Keys are lower-case BSP
// names. A value is (rules.ts `parsePick`):
// - a number: that screenshot of the map's Workshop page (1 is the first)
// - "workshop:<id>" or "workshop:<id>#<n>": that Workshop item (and screenshot)
// - "wiki:<file>": that picture of the TF2 Wiki (.jpg or .png)
// - "skip": no scraped picture (staff upload one instead)
// Renown's other picks (its own background pictures, "render") have no
// counterpart here: the 3D render is parked.

export const STILL_PICKS: Readonly<Record<string, number | string>> = {
	mvm_isolation_rc3: "wiki:Mvm_isolation_rc1_01.jpg",
};
