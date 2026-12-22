"use client";

import type { MapList } from "@hype/contracts/maps";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";

import { MapCard } from "./map-card";
import { apiQuery, type MapListState } from "./url-state";

/** Cards on the first row load at once; the rest when scrolled near. */
const EAGER_CARDS = 4;

/**
 * The wall of map cards. It keeps loading the page after the last cursor
 * (GET /api/maps) as the end nears the screen. Remount it (key) when the
 * state changes.
 */
export function MapWall({
	list,
	state,
}: {
	list: MapList;
	state: MapListState;
}) {
	const query = apiQuery(state);
	const wall = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialData: { pageParams: [undefined], pages: [list] },
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<MapList>("/api/maps", apiQuery(state, pageParam as string)),
		queryKey: ["maps", "wall", query],
	});
	const items = uniqueItems(wall.data.pages, (m) => m.name);

	return (
		<div className="space-y-6">
			<ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
				{items.map((map, index) => (
					<li className="grid" key={map.name}>
						<MapCard eager={index < EAGER_CARDS} map={map} />
					</li>
				))}
			</ul>
			<InfiniteEnd
				count={items.length}
				noun="maps"
				query={wall}
				skeletonClassName="h-40 rounded-xl"
			/>
		</div>
	);
}
