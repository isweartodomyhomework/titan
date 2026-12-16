// How many items a pick may hold (a giveaway takes up to GIVEAWAY_RULES.maxItems):
// "Select all" up to the limit, and the line under the form that names it.
import { formatNumberFull } from "@/lib/format";

/**
 * Add the `shown` items that are not picked yet, up to `maxItems` in all, in
 * the order they are shown. Returns the new ids and how many did not fit.
 */
export function addAll(
	selected: readonly string[],
	shown: readonly { id: string }[],
	maxItems?: number
): { ids: string[]; left: number } {
	const have = new Set(selected);
	const fresh = shown.map((i) => i.id).filter((id) => !have.has(id));
	const room =
		maxItems === undefined
			? fresh.length
			: Math.max(0, maxItems - selected.length);
	return {
		ids: [...selected, ...fresh.slice(0, room)],
		left: Math.max(0, fresh.length - room),
	};
}

/** "1,200 of up to 5,000 items", or what to remove when there are too many. */
export function itemsLine(count: number, maxItems?: number): string {
	const n = formatNumberFull(count);
	if (maxItems === undefined) {
		return `${n} ${count === 1 ? "item" : "items"}`;
	}
	const cap = formatNumberFull(maxItems);
	if (count > maxItems) {
		return `A giveaway can hold at most ${cap} items. Remove ${formatNumberFull(count - maxItems)} to create it.`;
	}
	return `${n} of up to ${cap} items`;
}
