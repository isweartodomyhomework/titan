"use client";

// Row selection of an admin list (#785), shared by every list with bulk
// actions: tick rows, tick the whole page, or take every row the current
// filter matches (the server resolves that filter itself). The selection is
// dropped when the rows change (another page, filter or search).
import { useCallback, useMemo, useState } from "react";

export type PageTick = "none" | "some" | "all";

export interface BulkSelection {
	/** Every row the filter matches is selected, not only the ticked ones. */
	allMatching: boolean;
	clear: () => void;
	/** How many rows the action will be for. */
	count: number;
	/** Ids ticked on this page (empty while `allMatching`). */
	ids: string[];
	isPicked: (id: string) => boolean;
	/** The header checkbox of the page. */
	page: PageTick;
	selectAllMatching: () => void;
	setPage: (on: boolean) => void;
	toggle: (id: string, on: boolean) => void;
	/** Rows the filter matches (all pages). */
	total: number;
}

/**
 * `pageIds`: ids of the rows shown, in order; `total`: rows the filter
 * matches; `resetKey`: changes whenever the shown rows do (page + filter).
 */
export function useBulkSelection(
	pageIds: readonly string[],
	total: number,
	resetKey: string
): BulkSelection {
	const [state, setState] = useState<{
		allMatching: boolean;
		key: string;
		picked: ReadonlySet<string>;
	}>({ allMatching: false, key: resetKey, picked: new Set() });
	// Another page or filter: start over (no stale ids from rows not shown).
	const current =
		state.key === resetKey
			? state
			: { allMatching: false, key: resetKey, picked: new Set<string>() };
	if (current !== state) {
		setState(current);
	}
	const { allMatching, picked } = current;

	const toggle = useCallback(
		(id: string, on: boolean) =>
			setState((s) => {
				const next = new Set(s.allMatching ? pageIds : s.picked);
				if (on) {
					next.add(id);
				} else {
					next.delete(id);
				}
				return { allMatching: false, key: s.key, picked: next };
			}),
		[pageIds]
	);
	const setPage = useCallback(
		(on: boolean) =>
			setState((s) => ({
				allMatching: false,
				key: s.key,
				picked: new Set(on ? pageIds : []),
			})),
		[pageIds]
	);
	const selectAllMatching = useCallback(
		() =>
			setState((s) => ({
				allMatching: true,
				key: s.key,
				picked: new Set(pageIds),
			})),
		[pageIds]
	);
	const clear = useCallback(
		() =>
			setState((s) => ({ allMatching: false, key: s.key, picked: new Set() })),
		[]
	);

	return useMemo(() => {
		const ids = allMatching ? [] : pageIds.filter((id) => picked.has(id));
		let page: PageTick = "none";
		if (allMatching || (ids.length > 0 && ids.length === pageIds.length)) {
			page = "all";
		} else if (ids.length > 0) {
			page = "some";
		}
		return {
			allMatching,
			clear,
			count: allMatching ? total : ids.length,
			ids,
			isPicked: (id: string) => allMatching || picked.has(id),
			page,
			selectAllMatching,
			setPage,
			toggle,
			total,
		};
	}, [
		allMatching,
		clear,
		pageIds,
		picked,
		selectAllMatching,
		setPage,
		toggle,
		total,
	]);
}
