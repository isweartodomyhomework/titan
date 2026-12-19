"use client";

import { useDeferredValue, useMemo, useState } from "react";

import {
	EMPTY_QUERY,
	type PickerItem,
	type PickerQuery,
	type PickerSort,
	pickerFacets,
	pickerResults,
	pickerSorts,
} from "./model";

export type ItemPickerState<T extends PickerItem> = ReturnType<
	typeof useItemPicker<T>
>;

/**
 * Search, filter and sort state of one picker over `items`, and the items
 * to show. `picked` is the ids the feature has picked (the "Picked" filter).
 */
export function useItemPicker<T extends PickerItem>(
	items: readonly T[],
	picked: readonly string[],
	defaultSort?: PickerSort
) {
	const [query, setQuery] = useState<PickerQuery>(() => ({
		...EMPTY_QUERY,
		sort: defaultSort ?? EMPTY_QUERY.sort,
	}));
	const sorts = useMemo(() => pickerSorts(items), [items]);
	const sort = sorts.includes(query.sort) ? query.sort : (sorts[0] ?? "name");
	// Typing stays smooth on a big inventory: the list catches up.
	const search = useDeferredValue(query.search);
	const pickedSet = useMemo(() => new Set(picked), [picked]);
	const pickedOnly = query.pickedOnly && pickedSet.size > 0;
	const results = useMemo(
		() =>
			pickerResults(items, { ...query, pickedOnly, search, sort }, pickedSet),
		[items, query, pickedOnly, search, sort, pickedSet]
	);
	const facets = useMemo(() => pickerFacets(items), [items]);
	const filtered =
		Boolean(query.search || query.type || query.quality || query.cls) ||
		pickedOnly;
	return {
		facets,
		filtered,
		pickedOnly,
		pickedSet,
		query: { ...query, sort },
		/** Clear the search and filters (the sort stays). */
		reset: () =>
			setQuery((q) => ({ ...EMPTY_QUERY, pickedOnly: false, sort: q.sort })),
		results,
		set: (patch: Partial<PickerQuery>) => setQuery((q) => ({ ...q, ...patch })),
		sorts,
		total: items.length,
	};
}
