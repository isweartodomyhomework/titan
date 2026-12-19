// Player-facing names of item types (#846). Seven types got new names; the
// stored type (store items, inventory rows, loadout categories, enum values,
// URL params, plugin keys) keeps the old one so existing items, loadouts and
// links keep working. Everything players read goes through `itemTypeName`,
// and searches and filters accept both names.

/** Stored type -> the name players see. Types not listed keep their name. */
export const ITEM_TYPE_NAMES: Readonly<Record<string, string>> = {
	"Battle Call": "Battle Cry",
	"Chat Dye": "Chat Paint",
	"Dispenser Theme": "Dispenser Music",
	"Medic Cry": "Medic Call",
	"Name Dye": "Name Paint",
	// #945: titles are stored as "Player Title", apart from the old "Hud Title".
	"Player Title": "Title",
	"Taunt Reaction": "Taunt Music",
	"Ubercharge Reaction": "Ubercharge Music",
};

/** Plural player-facing names of the renamed types. */
export const ITEM_TYPE_PLURALS: Readonly<Record<string, string>> = {
	"Battle Call": "Battle Cries",
	"Chat Dye": "Chat Paints",
	"Dispenser Theme": "Dispenser Music",
	"Medic Cry": "Medic Calls",
	"Name Dye": "Name Paints",
	"Player Title": "Titles",
	"Taunt Reaction": "Taunt Music",
	"Ubercharge Reaction": "Ubercharge Music",
};

const STORED_BY_NAME: ReadonlyMap<string, string> = new Map(
	Object.entries(ITEM_TYPE_NAMES).map(([stored, name]) => [
		name.toLowerCase(),
		stored,
	])
);

/** "Battle Call" -> "Battle Cry"; any other type comes back as it is. */
export function itemTypeName(type: string): string {
	return Object.hasOwn(ITEM_TYPE_NAMES, type)
		? (ITEM_TYPE_NAMES[type] ?? type)
		: type;
}

/** Plural name for a list heading: "Battle Cries", else `fallback`. */
export function itemTypePlural(type: string, fallback: string): string {
	return Object.hasOwn(ITEM_TYPE_PLURALS, type)
		? (ITEM_TYPE_PLURALS[type] ?? fallback)
		: fallback;
}

/**
 * The stored type for a filter value: a new name ("Battle Cry", any case)
 * becomes the stored one ("Battle Call"); anything else is returned as it is.
 */
export function storedItemType(value: string): string {
	return STORED_BY_NAME.get(value.trim().toLowerCase()) ?? value;
}

/**
 * The texts a search should try: the search itself and, when it holds a new
 * type name, the same text with the stored name, so "Battle Cry: Trager"
 * also finds the item named "Battle Call: Trager".
 */
export function itemTypeSearchTexts(search: string): string[] {
	let swapped = search;
	for (const [stored, name] of Object.entries(ITEM_TYPE_NAMES)) {
		const at = swapped.toLowerCase().indexOf(name.toLowerCase());
		if (at !== -1) {
			swapped = `${swapped.slice(0, at)}${stored}${swapped.slice(at + name.length)}`;
		}
	}
	return swapped === search ? [search] : [search, swapped];
}
