"use client";

import type { LfgPartiesResponse, LfgParty } from "@hype/contracts/chat";
import { useInfiniteQuery } from "@tanstack/react-query";

import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";

import { LfgTable } from "./lfg-table";

/**
 * The party board on /servers/parties (#873): the server renders the first
 * page for the address's filters, the next pages (by cursor) load as the
 * list end nears the screen. The cursor never goes in the address.
 */
export function LfgList({
	first,
	limit,
	view,
	words,
}: {
	first: LfgPartiesResponse;
	limit: number;
	/** Search, sort and filters as the address has them (no cursor). */
	view: Record<string, string | undefined>;
	/** Searched words, marked in the rows. */
	words: readonly string[];
}) {
	const list = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialData: { pageParams: [undefined], pages: [first] },
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<LfgPartiesResponse>("/api/chat/lfg", {
				...view,
				cursor: pageParam,
				limit,
			}),
		queryKey: ["chat", "lfg", "endless", view],
	});
	const parties = uniqueItems<LfgParty>(list.data.pages, (p) => p.id);
	return (
		<div>
			<LfgTable parties={parties} words={words} />
			<InfiniteEnd
				count={parties.length}
				noun="parties"
				query={list}
				skeletonClassName="h-16 rounded-lg"
			/>
		</div>
	);
}
