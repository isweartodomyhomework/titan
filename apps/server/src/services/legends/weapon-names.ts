// Weapon names for a legend's stats (#1118): the ledger keeps the item
// definition index the plugin sent (`weapon: "18"`); the weapon breakdown
// shows the item's name from the TF2 item data (tf2/catalog/class-items.ts),
// tried class by class. An index the data does not know, or data that cannot
// be read just now, shows as "Weapon #18". Never throws.
import { LEGEND_CLASSES } from "@hype/contracts/legends-hunt";

import { type ClassItems, createClassItems } from "../tf2/catalog/class-items";
import { tf2JsonSource } from "../tf2/catalog/source";

/** A weapon key the plugin sends: an item definition index. */
const DEFINDEX_RE = /^\d{1,6}$/;

let shared: ClassItems | null = null;

function classItems(): ClassItems | null {
	const source = tf2JsonSource();
	if (!source.configured) {
		return null;
	}
	shared ??= createClassItems(source);
	return shared;
}

/** The item data's name of one definition index, or null. Throws Tf2CatalogUnavailable. */
async function nameOf(
	items: ClassItems,
	defindex: number
): Promise<string | null> {
	for (const tfClass of LEGEND_CLASSES) {
		// biome-ignore lint/performance/noAwaitInLoops: most weapons are found in their first class file, read once and kept
		const item = await items.item(tfClass, defindex);
		if (item) {
			return item.name;
		}
	}
	return null;
}

/**
 * Labels by weapon key for a breakdown: the item's name, "Weapon #<index>"
 * when it is not known; keys that are not an index keep their own label.
 */
export async function legendWeaponLabels(
	keys: readonly unknown[],
	items: ClassItems | null = classItems()
): Promise<(key: string) => string> {
	const names = new Map<string, string>();
	const wanted = keys
		.map((k) => (typeof k === "string" ? k : ""))
		.filter((k) => DEFINDEX_RE.test(k));
	if (items) {
		try {
			for (const key of wanted) {
				// biome-ignore lint/performance/noAwaitInLoops: a breakdown has at most a few rows, the files are kept
				const name = await nameOf(items, Number(key));
				if (name) {
					names.set(key, name);
				}
			}
		} catch {
			// The item data cannot be read now: the indexes show as they are.
		}
	}
	return (key) =>
		names.get(key) ?? (DEFINDEX_RE.test(key) ? `Weapon #${key}` : key);
}
