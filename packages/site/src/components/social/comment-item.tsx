"use client";

import { Button } from "@hype/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { cn } from "@hype/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import {
	CopyIcon,
	EllipsisIcon,
	EyeOffIcon,
	FlagIcon,
	ReplyIcon,
	Trash2Icon,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "@/components/core/confirm-button";
import { Prose } from "@/components/site/prose";
import { ReportContentDialog } from "@/components/support/report-content-dialog";
import {
	ReportedNotice,
	useReportedFold,
} from "@/components/support/reported-fold";
import { api } from "@/lib/api-client";
import { splitPictures } from "@/lib/picture-attachments";
import { toast } from "@/lib/toast";
import { AuthorAvatar, AuthorLine } from "./author";
import { AuthorLiked, PostAuthorBadge } from "./author-marks";
import { useCommentGestures } from "./comment-gestures";
import { isPendingComment } from "./comment-threads";
import { errorToast } from "./feedback";
import { HeldComment } from "./held-comment";
import { LikeButton } from "./like-button";
import { TimeAgo } from "./time-ago";
import type { AuthorSummary, FeedComment } from "./types";

/**
 * `page`: the post's own page. `inline`: under a post in the feed. `sheet`:
 * the phone's comments sheet.
 */
export type CommentsLayout = "page" | "inline" | "sheet";

/** Left edge of a thread's replies: under the text of its comment. */
export const REPLY_INDENT: Record<CommentsLayout, string> = {
	inline: "pl-9",
	page: "pl-15",
	sheet: "pl-14",
};

/**
 * The thread line beside a group's replies: under the comment's picture
 * (centre 32px in, 12px inline, 30px in the sheet), from the comment's own
 * line across the gap down to the last reply or the fold row.
 */
export const REPLY_LINE: Record<CommentsLayout, string> = {
	inline: "before:left-[11px] before:-top-2.5",
	page: "before:left-[31px] before:-top-4",
	sheet: "before:left-[29px] before:-top-2.5",
};

/**
 * The round reply mark that shows behind a comment as it slides right; it
 * fills in once letting go would answer.
 */
function SwipeHint({ offset, armed }: { offset: number; armed: boolean }) {
	if (offset <= 0) {
		return null;
	}
	return (
		<span
			aria-hidden="true"
			className={cn(
				"absolute top-1/2 left-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-full transition-colors duration-150",
				armed ? "bg-foreground text-background" : "bg-muted text-foreground/60"
			)}
			style={{ opacity: Math.min(1, offset / 40) }}
		>
			<ReplyIcon className="size-4" />
		</span>
	);
}

/** The comment's menu (copy, report, delete) and the dialogs it opens. */
function CommentMenu({
	comment,
	open,
	onOpenChange,
	onDeleted,
	onHide,
	onReported,
}: {
	comment: FeedComment;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onDeleted: () => void;
	/** A reported comment shown anyway: fold it again (#201). */
	onHide?: () => void;
	onReported: () => void;
}) {
	const [confirm, setConfirm] = useState(false);
	const [reporting, setReporting] = useState(false);
	const remove = useMutation({
		mutationFn: () => api.delete(`/api/social/comments/${comment.id}`),
		onError: (error) => errorToast(error),
		onSuccess: () => {
			toast.success("Comment deleted");
			onDeleted();
		},
	});
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(comment.message);
			toast.success("Copied");
		} catch {
			toast.error("Couldn't copy the comment");
		}
	};
	return (
		<>
			<DropdownMenu onOpenChange={onOpenChange} open={open}>
				<DropdownMenuTrigger
					render={
						<Button
							aria-label="Comment actions"
							className="shrink-0 text-muted-foreground"
							data-tap=""
							size="icon-xs"
							variant="ghost"
						/>
					}
				>
					<EllipsisIcon />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem onClick={copy}>
						<CopyIcon /> Copy text
					</DropdownMenuItem>
					{onHide ? (
						<DropdownMenuItem onClick={onHide}>
							<EyeOffIcon /> Hide again
						</DropdownMenuItem>
					) : null}
					{comment.canReport ? (
						<DropdownMenuItem onClick={() => setReporting(true)}>
							<FlagIcon /> Report
						</DropdownMenuItem>
					) : null}
					{comment.canDelete ? (
						<DropdownMenuItem
							onClick={() => setConfirm(true)}
							variant="destructive"
						>
							<Trash2Icon /> Delete
						</DropdownMenuItem>
					) : null}
				</DropdownMenuContent>
			</DropdownMenu>
			<ConfirmDialog
				confirmLabel="Delete"
				description="This comment will be removed from the post."
				destructive
				onConfirm={() => remove.mutate()}
				onOpenChange={setConfirm}
				open={confirm}
				title="Delete comment?"
			/>
			<ReportContentDialog
				onOpenChange={setReporting}
				onReported={onReported}
				open={reporting}
				targetId={comment.id}
				type="comment"
			/>
		</>
	);
}

/** Like and Reply under a comment, and the post author's like mark. */
function CommentActions({
	comment,
	postAuthor,
	viewerIsPostAuthor,
	canReply,
	onReply,
}: {
	comment: FeedComment;
	postAuthor: AuthorSummary | null;
	viewerIsPostAuthor: boolean;
	canReply: boolean;
	onReply: (comment: FeedComment) => void;
}) {
	// The author's own like shows on their photo at once, not after a reload.
	const [authorLiked, setAuthorLiked] = useState(comment.likedByPostAuthor);
	return (
		<div
			className="mt-1 -ml-2 flex items-center gap-1 text-muted-foreground"
			data-comment-actions=""
		>
			<LikeButton
				endpoint={`/api/social/comments/${comment.id}/like`}
				initialCount={comment.likeCount}
				initialLiked={comment.liked}
				onLikedChange={
					viewerIsPostAuthor && !comment.byPostAuthor
						? setAuthorLiked
						: undefined
				}
			/>
			{canReply ? (
				<Button
					aria-label={`Reply to ${comment.author.name}`}
					data-tap=""
					onClick={() => onReply(comment)}
					size="xs"
					variant="ghost"
				>
					<ReplyIcon className="size-3.5" strokeWidth={2.5} />
					Reply
				</Button>
			) : null}
			{postAuthor && authorLiked ? (
				<AuthorLiked
					author={postAuthor}
					className="ml-1"
					fresh={!comment.likedByPostAuthor}
				/>
			) : null}
		</div>
	);
}

/** A comment on its way: its words as they were typed, its pictures below. */
export function PendingMessage({ message }: { message: string }) {
	const { text, urls } = splitPictures(message);
	return (
		<>
			{text ? (
				<p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{text}</p>
			) : null}
			{urls.length > 0 ? (
				<div className="mt-1.5 flex flex-wrap gap-2">
					{urls.map((url) => (
						// biome-ignore lint/performance/noImgElement: the player's own upload, shown for a moment
						<img
							alt=""
							className="size-24 rounded-xl bg-muted object-cover"
							height={96}
							key={url}
							src={url}
							width={96}
						/>
					))}
				</div>
			) : null}
		</>
	);
}

export interface CommentItemProps {
	canReply: boolean;
	comment: FeedComment;
	layout: CommentsLayout;
	/** A reply, drawn under its comment. */
	nested?: boolean;
	/** A held reply came in: the real comment to show in its place (#788). */
	onApproved?: (comment: FeedComment) => void;
	onDeleted: () => void;
	onReply: (comment: FeedComment) => void;
	/** Who wrote the post (null: a news or system post). */
	postAuthor: AuthorSummary | null;
	/** The viewer wrote the post and approves its held replies (#788). */
	reviewsReplies?: boolean;
	/** Has replies under it: a thread line runs down from the picture. */
	threaded?: boolean;
	viewerIsPostAuthor: boolean;
}

/** A comment, or a reply held for the author's approval (#788). */
export function CommentItem(props: CommentItemProps) {
	return props.comment.awaitingApproval ? (
		<HeldComment {...props} />
	) : (
		<PostedComment {...props} />
	);
}

function PostedComment({
	comment,
	layout,
	nested = false,
	postAuthor,
	viewerIsPostAuthor,
	canReply,
	onReply,
	onDeleted,
	threaded = false,
}: CommentItemProps) {
	const [menu, setMenu] = useState(false);
	const pending = isPendingComment(comment);
	const gestures = useCommentGestures({
		canSwipe: canReply && !pending,
		onLongPress: () => setMenu(true),
		onSwipe: () => onReply(comment),
	});
	const fold = useReportedFold(comment.fold);
	const page = layout === "page";
	const sheet = layout === "sheet";
	// The sheet follows the phone apps: 28px photos at every depth.
	const avatarSize =
		sheet || !(nested || layout === "inline") ? "default" : "sm";
	const avatarClass = sheet ? "size-7" : undefined;
	const avatar = (
		<AuthorAvatar
			author={comment.author}
			className={avatarClass}
			size={avatarSize}
		/>
	);
	const metaText = sheet ? "text-[13px]" : "text-xs";
	const row = { avatar, id: comment.id, nested, page, sheet };
	if (pending) {
		return (
			<PendingRow
				{...row}
				author={comment.author}
				message={comment.message}
				metaText={metaText}
			/>
		);
	}
	// Reported (#201): a fold row until "Show anyway"; its replies still show.
	if (fold.folded && fold.reason) {
		return (
			<FoldedRow
				{...row}
				onShow={fold.show}
				reason={fold.reason}
				threaded={threaded}
			/>
		);
	}
	return (
		<li
			className={cn(
				"relative flex touch-pan-y scroll-mt-24 gap-3 rounded-2xl transition-colors target:bg-brand/10",
				page ? "px-4 py-3 hover:bg-muted/50" : "py-2",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={comment.id}
			id={`comment-${comment.id}`}
			{...gestures.handlers}
		>
			<SwipeHint armed={gestures.armed} offset={gestures.offset} />
			<div
				className={cn(
					"flex min-w-0 flex-1 gap-3",
					gestures.offset === 0 &&
						"transition-transform duration-200 ease-out motion-reduce:transition-none"
				)}
				style={
					gestures.offset > 0
						? { transform: `translateX(${gestures.offset}px)` }
						: undefined
				}
			>
				{threaded ? (
					<div className="flex shrink-0 flex-col items-center">
						{avatar}
						<span
							aria-hidden="true"
							className="mt-1.5 w-0.5 flex-1 rounded-full bg-foreground/15"
						/>
					</div>
				) : (
					avatar
				)}
				<div className="min-w-0 flex-1">
					<div className="flex items-center justify-between gap-2">
						<div
							className={cn(
								"flex min-w-0 items-center gap-1.5 text-muted-foreground max-sm:flex-1 max-sm:flex-wrap max-sm:gap-y-0",
								metaText
							)}
						>
							{/* Phones: the name and time on the first line (the name cut
							    with "…" only when both do not fit), the staff badge, level
							    and Author badge on a second line. */}
							<AuthorLine
								author={comment.author}
								className="max-sm:contents max-sm:[&>:first-child]:max-w-max max-sm:[&>:first-child]:grow max-sm:[&>:first-child]:basis-0 max-sm:[&>:not(:first-child)]:order-2"
								// A reply's row is narrow on phones: the name comes first.
								levelClassName={nested ? "max-sm:hidden" : undefined}
							/>
							{comment.byPostAuthor ? (
								<span className="flex shrink-0 max-sm:order-2">
									<PostAuthorBadge />
								</span>
							) : null}
							<span className="flex shrink-0 items-center gap-1.5">
								<span aria-hidden="true">·</span>
								<TimeAgo
									className="shrink-0 whitespace-nowrap"
									date={comment.createdAt}
								/>
							</span>
							<span
								aria-hidden="true"
								className="hidden max-sm:order-1 max-sm:block max-sm:basis-full"
							/>
						</div>
						<CommentMenu
							comment={comment}
							onDeleted={onDeleted}
							onHide={fold.canHide ? fold.hide : undefined}
							onOpenChange={setMenu}
							onReported={fold.reported}
							open={menu}
						/>
					</div>
					<Prose
						className={cn("mt-0.5", page && "text-[15px]")}
						html={comment.html}
					/>
					<CommentActions
						canReply={canReply}
						comment={comment}
						onReply={onReply}
						postAuthor={postAuthor}
						viewerIsPostAuthor={viewerIsPostAuthor}
					/>
				</div>
			</div>
		</li>
	);
}

interface RowParts {
	avatar: ReactNode;
	id: string;
	nested: boolean;
	page: boolean;
	sheet: boolean;
}

/** A comment still posting (optimistic), dimmed. */
function PendingRow({
	author,
	avatar,
	id,
	message,
	metaText,
	nested,
	page,
	sheet,
}: RowParts & {
	author: Parameters<typeof AuthorLine>[0]["author"];
	message: Parameters<typeof PendingMessage>[0]["message"];
	metaText: string;
}) {
	return (
		<li
			aria-busy="true"
			className={cn(
				"flex gap-3 py-2 opacity-60",
				page && "px-4 py-3",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={id}
		>
			{avatar}
			<div className="min-w-0 flex-1">
				<div
					className={cn(
						"flex min-w-0 items-center gap-1.5 text-muted-foreground",
						metaText
					)}
				>
					<AuthorLine author={author} />
					<span aria-hidden="true">·</span>
					<span>Posting…</span>
				</div>
				<PendingMessage message={message} />
			</div>
		</li>
	);
}

/** A reported comment folded until "Show anyway" (#201). */
function FoldedRow({
	avatar,
	id,
	nested,
	onShow,
	page,
	reason,
	sheet,
	threaded,
}: RowParts & {
	onShow: () => void;
	reason: Parameters<typeof ReportedNotice>[0]["reason"];
	threaded: boolean;
}) {
	return (
		<li
			className={cn(
				"flex scroll-mt-24 gap-3 py-2",
				page && "px-4 py-3",
				sheet && "px-4",
				nested && "pl-0"
			)}
			data-comment=""
			data-comment-id={id}
			id={`comment-${id}`}
		>
			<div className="flex shrink-0 flex-col items-center">
				{avatar}
				{threaded ? (
					<span
						aria-hidden="true"
						className="mt-1.5 w-0.5 flex-1 rounded-full bg-foreground/15"
					/>
				) : null}
			</div>
			<ReportedNotice
				className="flex-1 self-start"
				onShow={onShow}
				reason={reason}
			/>
		</li>
	);
}
