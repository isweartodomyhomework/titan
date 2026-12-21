"use client";

import type {
	PlayerContractBoard,
	PlayerContractSummary,
} from "@hype/contracts/player-contracts";
import { useInfiniteQuery } from "@tanstack/react-query";

import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";

import { JobCard } from "./job-card";

const PATH = "/api/player-contracts";

/**
 * The workshop contracts grid (#873): the server renders the first page, the
 * next pages load as the end of the grid nears the screen. The board has no
 * `limit` field, so this is `useEndless` written out.
 */
export function JobBoard({
	first,
	query,
}: {
	first: PlayerContractBoard;
	/** The URL's filters and sort, without the page. */
	query: Record<string, string>;
}) {
	const list = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialData: { pageParams: [first.page], pages: [first] },
		initialPageParam: first.page,
		queryFn: ({ pageParam }) =>
			api.get<PlayerContractBoard>(PATH, { ...query, page: Number(pageParam) }),
		queryKey: ["player-contracts", "board", "endless", query, first.page],
	});
	const { pages } = list.data;
	const jobs = uniqueItems(pages, (job: PlayerContractSummary) => job.id);
	// A plain link to the next page, so "Load more" works before the script.
	const next = new URLSearchParams(query);
	next.set("page", String((pages.at(-1)?.page ?? first.page) + 1));
	return (
		<div>
			<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
				{jobs.map((job) => (
					<JobCard job={job} key={job.id} />
				))}
			</div>
			<InfiniteEnd
				count={jobs.length}
				nextHref={`/workshop/contracts?${next.toString()}`}
				noun="contracts"
				query={list}
				skeletonClassName="h-40 rounded-xl"
			/>
		</div>
	);
}
