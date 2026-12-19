"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import {
	EMPTY_QUERY,
	hasTradableChoice,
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

export interface ItemPickerOptions {
	defaultSort?: PickerSort;
	/**
	 * The feature searches on its server (a whole catalogue): the picker sends
	 * the search here, a moment after typing stops, and does not filter by
	 * name itself. Filters and sort still run over the items handed back.
	 */
	onSearch?: (search: string) => void;
}

/** Wait after the last key before a server search. */
const SEARCH_WAIT_MS = 250;

/**
 * Search, filter and sort state of one picker over `items`, and the items
 * to show. `picked` is the ids the feature has picked (the "Picked" filter).
 */
export function useItemPicker<T extends PickerItem>(
	items: readonly T[],
	picked: readonly string[],
	options: ItemPickerOptions = {}
) {
	const { defaultSort, onSearch } = options;
	const [query, setQuery] = useState<PickerQuery>(() => ({
		...EMPTY_QUERY,
		sort: defaultSort ?? EMPTY_QUERY.sort,
	}));
	const given = defaultSort === "given";
	const sorts = useMemo(() => pickerSorts(items, given), [items, given]);
	const sort = sorts.includes(query.sort) ? query.sort : (sorts[0] ?? "name");
	// Typing stays smooth on a big inventory: the list catches up.
	const deferred = useDeferredValue(query.search);
	const remote = Boolean(onSearch);
	const search = remote ? "" : deferred;
	const sendSearch = useRef(onSearch);
	sendSearch.current = onSearch;
	useEffect(() => {
		if (!remote) {
			return;
		}
		const timer = setTimeout(
			() => sendSearch.current?.(query.search.trim()),
			SEARCH_WAIT_MS
		);
		return () => clearTimeout(timer);
	}, [remote, query.search]);
	const pickedSet = useMemo(() => new Set(picked), [picked]);
	const pickedOnly = query.pickedOnly && pickedSet.size > 0;
	const tradableChoice = useMemo(() => hasTradableChoice(items), [items]);
	const tradableOnly = query.tradableOnly && tradableChoice;
	const results = useMemo(
		() =>
			pickerResults(
				items,
				{ ...query, pickedOnly, search, sort, tradableOnly },
				pickedSet
			),
		[items, query, pickedOnly, search, sort, tradableOnly, pickedSet]
	);
	const facets = useMemo(() => pickerFacets(items), [items]);
	const filtered =
		Boolean(query.search || query.type || query.quality || query.cls) ||
		pickedOnly ||
		tradableOnly;
	return {
		facets,
		filtered,
		pickedOnly,
		pickedSet,
		query: { ...query, sort },
		/** Clear the search and filters (the sort stays). */
		reset: () => setQuery((q) => ({ ...EMPTY_QUERY, sort: q.sort })),
		results,
		set: (patch: Partial<PickerQuery>) => setQuery((q) => ({ ...q, ...patch })),
		sorts,
		total: items.length,
		tradableChoice,
		tradableOnly,
	};
}
