"use client";

import { Alert, AlertDescription } from "@hype/ui/components/alert";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { AuthorAvatar } from "@/components/social/author";
import { Comments } from "@/components/social/comments";
import { POST_MAX_LENGTH } from "@/components/social/composer";
import { errorToast } from "@/components/social/feedback";
import {
	ReplyBar,
	useReplyOrder,
} from "@/components/social/insights/reply-bar";
import { MarkdownEditor } from "@/components/social/markdown-editor";
import { PostCard, postHref } from "@/components/social/post-card";
import { PlayerLink } from "@/components/social/profile-hover";
import type { FeedPost, PostDetailResponse } from "@/components/social/types";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

/* Only a post's author sees its insights (#790): they load for them alone. */
const ViewsLink = dynamic(
	() =>
		import("@/components/social/insights/post-insights-card").then(
			(m) => m.ViewsLink
		),
	{ ssr: false }
);
const PostInsightsCard = dynamic(
	() =>
		import("@/components/social/insights/post-insights-card").then(
			(m) => m.PostInsightsCard
		),
	{ ssr: false }
);
const PostActivitySheet = dynamic(
	() =>
		import("@/components/social/insights/post-activity").then(
			(m) => m.PostActivitySheet
		),
	{ ssr: false }
);

function EditPost({ post }: { post: FeedPost }) {
	const router = useRouter();
	const [content, setContent] = useState(post.message);
	const save = useMutation({
		mutationFn: () => api.patch(`/api/social/posts/${post.id}`, { content }),
		onError: (error) => errorToast(error),
		onSuccess: () => {
			toast.success("Post updated");
			router.push(postHref(post.id));
			router.refresh();
		},
	});
	return (
		<Card>
			<CardHeader>
				<CardTitle>Edit post</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3">
				<MarkdownEditor
					autoFocus
					maxLength={POST_MAX_LENGTH}
					onChange={setContent}
					rows={6}
					value={content}
				/>
				<div className="flex justify-end gap-2">
					<Button
						nativeButton={false}
						render={<Link href={postHref(post.id)} />}
						variant="ghost"
					>
						Cancel
					</Button>
					<Button
						disabled={!content.trim() || save.isPending}
						onClick={() => save.mutate()}
					>
						Save changes
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}

export function PostDetail({
	data,
	mode,
}: {
	data: PostDetailResponse;
	mode: "view" | "edit" | "source";
}) {
	const { post, participants } = data;
	const router = useRouter();
	const [commentCount, setCommentCount] = useState(post.commentCount);
	const [activityOpen, setActivityOpen] = useState(false);
	const replyOrder = useReplyOrder(post.id);
	const canComment = post.deleted === 0;
	// Insights are the author's own (#790): canEdit is their visible post.
	const isAuthor = post.canEdit && mode === "view";
	return (
		<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
			<div className="min-w-0 space-y-3">
				{mode === "source" ? (
					<Alert>
						<AlertDescription>
							Viewing the source of this post.{" "}
							<Link className="underline" href={postHref(post.id)}>
								Back to post
							</Link>
						</AlertDescription>
					</Alert>
				) : null}
				{mode === "edit" ? <EditPost post={post} /> : null}
				{mode === "source" ? (
					<pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border bg-muted p-3 font-mono text-xs">
						{post.message}
					</pre>
				) : null}
				{mode === "view" ? (
					<PostCard
						className="hover:bg-transparent"
						pageComments={{ count: commentCount }}
						post={post}
					/>
				) : null}
				{mode === "view" ? (
					<div className="flex items-center gap-3 px-4 text-muted-foreground text-xs">
						{isAuthor ? <ViewsLink postId={post.id} /> : null}
						{post.kind === "user" && post.deleted === 0 ? (
							<Link
								className="hover:underline"
								href={`/activity/${post.id}?source=1` as Route}
							>
								View source
							</Link>
						) : null}
					</div>
				) : null}
				{mode === "view" && canComment ? (
					<div className="space-y-3 pt-5">
						<ReplyBar
							onActivity={isAuthor ? () => setActivityOpen(true) : undefined}
							order={replyOrder}
						/>
						<Comments
							arrange={replyOrder.arrange}
							layout="page"
							onCountChange={(d) => {
								setCommentCount((n) => Math.max(0, n + d));
								// The Commenters list beside it is drawn on the server.
								router.refresh();
							}}
							postAuthor={post.author}
							postId={post.id}
						/>
					</div>
				) : null}
			</div>
			<aside className="space-y-3">
				{isAuthor ? <PostInsightsCard postId={post.id} /> : null}
				{isAuthor ? (
					<PostActivitySheet
						onOpenChange={setActivityOpen}
						open={activityOpen}
						post={post}
					/>
				) : null}
				<Card size="sm">
					<CardHeader>
						<CardTitle>Likes</CardTitle>
					</CardHeader>
					<CardContent>
						{participants.likers.length === 0 ? (
							<p className="text-muted-foreground text-sm">No likes yet.</p>
						) : (
							<div className="flex flex-wrap gap-1.5">
								{participants.likers.map((u) => (
									<PlayerLink
										aria-label={u.name}
										key={u.id}
										steamId={u.steamId}
										title={u.name}
									>
										<AuthorAvatar author={u} size="sm" />
									</PlayerLink>
								))}
							</div>
						)}
					</CardContent>
				</Card>
				<Card size="sm">
					<CardHeader>
						<CardTitle>Commenters</CardTitle>
					</CardHeader>
					<CardContent>
						{participants.commenters.length === 0 ? (
							<p className="text-muted-foreground text-sm">No comments yet.</p>
						) : (
							<ul className="space-y-1.5">
								{participants.commenters.map(({ user, count }) => (
									<li className="flex items-center gap-2" key={user.id}>
										<AuthorAvatar author={user} size="sm" />
										<PlayerLink
											className="truncate text-sm hover:underline"
											steamId={user.steamId}
										>
											{user.name}
										</PlayerLink>
										<CareerLevelChip
											level={user.level}
											rebirths={user.rebirths}
										/>
										{count > 1 ? (
											<Badge className="ml-auto" variant="secondary">
												{count}
											</Badge>
										) : null}
									</li>
								))}
							</ul>
						)}
					</CardContent>
				</Card>
			</aside>
		</div>
	);
}
