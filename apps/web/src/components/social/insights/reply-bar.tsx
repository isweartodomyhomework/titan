"use client";

// The bar over a post's replies (#790): sort, the Following filter, and for
// the post's author "View activity".
import { useQuery } from "@tanstack/react-query";
import {
	ArrowDownUpIcon,
	ChevronRightIcon,
	ListFilterIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { commentsKey } from "@/components/social/comments";
import type { FeedComment } from "@/components/social/types";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { PickMenu } from "./pick-menu";
import {
	arrangeThreads,
	REPLY_FILTER_LABEL,
	REPLY_SORT_LABEL,
	type ReplyFilter,
	type ReplySort,
} from "./reply-order";

/** The comments response, with whom of the commenters the viewer follows. */
interface CommentsWithFollowing {
	following?: string[];
	items: FeedComment[];
}

export function useReplyOrder(postId: string) {
	const me = useMe();
	const viewerId = me.data?.user.id;
	const [sort, setSort] = useState<ReplySort>("top");
	const [filter, setFilter] = useState<ReplyFilter>("all");
	// The same query as the comments under it: one request.
	const comments = useQuery({
		queryFn: () =>
			api.get<CommentsWithFollowing>(`/api/social/posts/${postId}/comments`),
		queryKey: commentsKey(postId),
	});
	const followingList = comments.data?.following;
	const arrange = useMemo(() => {
		const following = new Set(followingList ?? []);
		return (rows: FeedComment[]) =>
			arrangeThreads(rows, { filter, following, sort, viewerId });
	}, [filter, followingList, sort, viewerId]);
	const items = comments.data?.items;
	const noneFollowed =
		filter === "following" &&
		Boolean(items) &&
		arrange(items ?? []).length === 0;
	return {
		arrange,
		filter,
		noneFollowed,
		setFilter,
		setSort,
		signedIn: Boolean(viewerId),
		sort,
	};
}

export function ReplyBar({
	order,
	onActivity,
}: {
	order: ReturnType<typeof useReplyOrder>;
	/** The post's author: opens the post's activity. */
	onActivity?: () => void;
}) {
	return (
		<div>
			<ReplyBarRow onActivity={onActivity} order={order} />
			{order.noneFollowed ? (
				<p className="px-4 pt-3 text-muted-foreground text-sm">
					No replies from people you follow yet.
				</p>
			) : null}
		</div>
	);
}

function ReplyBarRow({
	order,
	onActivity,
}: {
	order: ReturnType<typeof useReplyOrder>;
	onActivity?: () => void;
}) {
	return (
		<div className="flex items-center gap-1 rounded-xl bg-muted/50 px-2 py-1">
			<PickMenu
				icon={<ArrowDownUpIcon aria-hidden className="size-3.5" />}
				labels={REPLY_SORT_LABEL}
				onChange={order.setSort}
				title="Sort replies"
				value={order.sort}
			/>
			{order.signedIn ? (
				<PickMenu
					icon={<ListFilterIcon aria-hidden className="size-3.5" />}
					labels={REPLY_FILTER_LABEL}
					onChange={order.setFilter}
					title="Show replies from"
					value={order.filter}
				/>
			) : null}
			{onActivity ? (
				<button
					className="ml-auto flex min-h-9 items-center gap-0.5 rounded-md px-2 font-semibold text-muted-foreground text-xs hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onClick={onActivity}
					type="button"
				>
					View activity
					<ChevronRightIcon aria-hidden className="size-3.5" />
				</button>
			) : null}
		</div>
	);
}
