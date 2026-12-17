// How many items a pick may hold (a giveaway takes up to GIVEAWAY_RULES.maxItems,
// a lottery contribution up to LOTTERY_RULES.maxItems): "Select all" up to the
// limit, and the line under the form that names it.
import { formatNumberFull } from "@/lib/format";

/**
 * Add the `found` items that are not picked yet, up to `maxItems` in all, in
 * the order they come.
 */
export function addAll<T extends { id: string }>(
	picked: readonly T[],
	found: readonly T[],
	maxItems?: number
): T[] {
	const have = new Set(picked.map((i) => i.id));
	const fresh = found.filter((i) => !have.has(i.id));
	const room =
		maxItems === undefined
			? fresh.length
			: Math.max(0, maxItems - picked.length);
	return [...picked, ...fresh.slice(0, room)];
}

/** Take `item` out of the pick, or add it when there is room. */
export const togglePick = <T extends { id: string }>(
	picked: readonly T[],
	item: T,
	maxItems?: number
): T[] =>
	picked.some((i) => i.id === item.id)
		? picked.filter((i) => i.id !== item.id)
		: addAll(picked, [item], maxItems);

/** Every copy of every group as an item of its own ("Select all"). */
export const copiesOf = <T extends { id: string }>(
	groups: readonly { ids: readonly string[]; item: T }[]
): T[] => groups.flatMap((g) => g.ids.map((id) => ({ ...g.item, id })));

/** "Showing 100 of 2,431 items", or the plain count once all are shown. */
export function shownLine(shown: number, total: number, searching: boolean) {
	const items = total === 1 ? "item" : "items";
	const what = searching ? `${items} found` : items;
	return shown < total
		? `Showing ${formatNumberFull(shown)} of ${formatNumberFull(total)} ${what}`
		: `${formatNumberFull(total)} ${what}`;
}

const GIVEAWAY = { name: "A giveaway", todo: "create it" };
/** A lottery contribution, for `itemsLine`. */
export const CONTRIBUTION = { name: "A contribution", todo: "send it" };

/**
 * "1,200 of up to 5,000 items", or what to remove when there are too many.
 * `form` is what the items are for (a giveaway unless given).
 */
export function itemsLine(
	count: number,
	maxItems?: number,
	form = GIVEAWAY
): string {
	const n = formatNumberFull(count);
	if (maxItems === undefined) {
		return `${n} ${count === 1 ? "item" : "items"}`;
	}
	const cap = formatNumberFull(maxItems);
	if (count > maxItems) {
		return `${form.name} can hold at most ${cap} items. Remove ${formatNumberFull(count - maxItems)} to ${form.todo}.`;
	}
	return `${n} of up to ${cap} items`;
}
