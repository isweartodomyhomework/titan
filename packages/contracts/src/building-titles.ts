// Building titles as inventory items (#1346): a title shown above the owner's
// Engineer buildings (sentry gun, dispenser, teleporters) in the game, bought
// and equipped like a title (./player-titles.ts). A building title is a normal
// item of type "Building Title" named "Building Title: <words>"; its colour is
// the item's `function`, 6 hex digits like a title's, which the game lifts to
// read on black (titan-hud/building-titles.sp). It has its own loadout slot,
// so a player wears a title and a building title at once.
//
// Pure data and functions: web, native and the server import this file.

/** The stored item type of a building title (never contains "Player Title"). */
export const BUILDING_TITLE_ITEM_TYPE = "Building Title";

/** The loadout slot of the building title (next free id after spawn music, 78). */
export const BUILDING_TITLE_SLOT_ID = 79;

/** The slot's key in the game's loadout (game-contract LOADOUT_SLOTS). */
export const BUILDING_TITLE_SLOT_KEY = "buildingtitle";

/** Item names of building titles start with this; the shown text is the rest. */
export const BUILDING_TITLE_NAME_PREFIX = "Building Title: ";

/** Whether an item type is the building title type (a "Limited" one too). */
export const isBuildingTitleItemType = (
	type: string | null | undefined
): boolean => (type ?? "").includes(BUILDING_TITLE_ITEM_TYPE);

/** The words a building title shows: its name without the prefix. */
export function buildingTitleText(name: string): string {
	const trimmed = name.trim();
	return trimmed.startsWith(BUILDING_TITLE_NAME_PREFIX)
		? trimmed.slice(BUILDING_TITLE_NAME_PREFIX.length).trim()
		: trimmed;
}
