"use client";

import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useInfiniteQuery } from "@tanstack/react-query";

import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { QueryView } from "@/components/site/query-state";
import { SAMPLE_THREADS } from "@/components/social/social-samples";
import { ThreadCard } from "@/components/social/thread-card";
import type { ThreadCard as ThreadCardT } from "@/components/social/types";
import { api } from "@/lib/api-client";

interface ThreadPage {
	items: ThreadCardT[];
	page: number;
	pages: number;
}

/** profiles.php Forum tab (load_user_threads.php), 15 per page. */
export function ProfileThreads({ steamId }: { steamId: string }) {
	const threads = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			api.get<ThreadPage>(`/api/social/profiles/${steamId}/threads`, {
				limit: 15,
				page: pageParam,
			}),
		queryKey: ["social", "profile-threads", steamId],
	});
	const items = uniqueItems(threads.data?.pages, (t) => t.id);
	return (
		<QueryView
			data={threads.data ? items : undefined}
			empty={
				<Empty className="border border-dashed">
					<EmptyHeader>
						<EmptyTitle>No threads found</EmptyTitle>
						<EmptyDescription>
							This player has not started any forum threads.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			}
			error={threads.error}
			errorTitle="Couldn't load threads"
			isEmpty={(rows) => rows.length === 0}
			label="Loading threads"
			loading={threads.isPending}
			onRetry={() => threads.refetch()}
			sample={SAMPLE_THREADS}
		>
			{(rows) => (
				<div className="space-y-3">
					{rows.map((t) => (
						<ThreadCard key={t.id} thread={t} />
					))}
					<InfiniteEnd count={rows.length} noun="threads" query={threads} />
				</div>
			)}
		</QueryView>
	);
}
