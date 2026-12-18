"use client";

import type { ReplyAudience, ReplyRules } from "@hype/contracts/social";
import { SheetBody, SheetFooter } from "@hype/ui/components/bottom-sheet";
import { cn } from "@hype/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
	ComposerReply,
	useComposer,
} from "@/components/composer/composer-context";
import { requestComposerReply } from "@/components/composer/composer-events";
import { replyCheck } from "@/components/composer/composer-state";
import { QueryView } from "@/components/site/query-state";
import { SignInRequired } from "@/components/site/sign-in-required";
import { useInvalidateMe, useMe } from "@/hooks/use-me";
import { usePictureAttachments } from "@/hooks/use-picture-attachments";
import { scrollBehavior } from "@/lib/a11y";
import { api, outcomeUncertain } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { errorMessage } from "@/lib/error-message";
import { type AttachedPicture, withPictures } from "@/lib/picture-attachments";
import { toast } from "@/lib/toast";
import { CommentBox, CommentBoxActions } from "./comment-box";
import {
	COMMENT_MAX_LENGTH,
	canSendDraft,
	pictureProps,
	ReplyingTo,
	type ReplyTarget,
	SheetComposer,
} from "./comment-composer-parts";
import { CommentItem, type CommentsLayout } from "./comment-item";
import {
	type CommentThread,
	groupThreads,
	mentionOf,
	pendingComment,
	startReply,
	stopReply,
	viewerAuthor,
} from "./comment-threads";
import { errorToast, rewardToast } from "./feedback";
import { MarkdownEditor } from "./markdown-editor";
import { POST_COMMENTS_ID } from "./post-href";
import { foldReplies } from "./reply-fold";
import { SignInPrompt } from "./sign-in-prompt";
import { SAMPLE_FEED_COMMENTS } from "./social-samples";
import type { AuthorSummary, DailyReward, FeedComment } from "./types";

export const commentsKey = (postId: string) =>
	["social", "comments", postId] as const;

interface CommentsData {
	items: FeedComment[];
	/** Who may reply here and whether replies wait for approval (#788). */
	rules?: ReplyRules;
}

/** Said in place of the reply box when the post's setting leaves the viewer out. */
const REPLY_LIMIT: Record<ReplyAudience, string> = {
	anyone: "You can't reply to this post.",
	followers: "Only the author's followers can reply to this post.",
	following: "Only profiles the author follows can reply to this post.",
	mentioned: "Only profiles mentioned in this post can reply to it.",
};

/** Left edge of a thread's replies: under the text of its comment. */
const REPLY_INDENT: Record<CommentsLayout, string> = {
	inline: "pl-9",
	page: "pl-15",
	sheet: "pl-14",
};

/**
 * The thread line beside a group's replies: under the comment's picture
 * (centre 32px in, 12px inline, 30px in the sheet), from the comment's own
 * line across the gap down to the last reply or the fold row.
 */
const REPLY_LINE: Record<CommentsLayout, string> = {
	inline: "before:left-[11px] before:-top-2.5",
	page: "before:left-[31px] before:-top-4",
	sheet: "before:left-[29px] before:-top-2.5",
};

interface CommentBody {
	content: string;
	replyTo?: string;
}

interface PostedComment {
	comment: FeedComment;
	reward: DailyReward | null;
}

/** A comment on its way: what to put back if the server refuses it. */
interface SentComment {
	draft: string;
	pendingId: string;
	pictures: readonly AttachedPicture[];
	reply: ReplyTarget | null;
}

/** What the post's reply setting (#788) means for this viewer. */
interface ReplyGate {
	/** May reply (signed in, and the setting lets them). */
	canReply: boolean;
	/** Said in place of the reply box, when the setting leaves them out. */
	limit: string | null;
	/** Their replies wait for the author's approval. */
	reviewed: boolean;
	/** They wrote the post: they approve held replies. */
	reviews: boolean;
}

function replyGate(
	rules: ReplyRules | undefined,
	signedIn: boolean
): ReplyGate {
	if (!(signedIn && rules)) {
		return { canReply: signedIn, limit: null, reviewed: false, reviews: false };
	}
	return {
		canReply: rules.canReply,
		limit: rules.canReply ? null : REPLY_LIMIT[rules.replyAudience],
		reviewed: rules.canReply && rules.approveReplies && !rules.reviewsReplies,
		reviews: rules.reviewsReplies,
	};
}

function RuleNote({ sheet, text }: { sheet: boolean; text: string }) {
	return (
		<p
			className={cn(
				"text-muted-foreground text-xs",
				sheet ? "px-4 py-2" : "py-1"
			)}
			data-testid="reply-rule"
		>
			{text}
		</p>
	);
}

/** The reply box, or why there is none, and a word when replies are reviewed. */
function GatedComposer({
	children,
	gate,
	sheet,
}: {
	children: ReactNode;
	gate: ReplyGate;
	sheet: boolean;
}) {
	if (gate.limit) {
		return <RuleNote sheet={sheet} text={gate.limit} />;
	}
	return (
		<>
			{children}
			{gate.reviewed ? (
				<RuleNote
					sheet={sheet}
					text="The author approves replies before they show."
				/>
			) : null}
		</>
	);
}

/** A reply held for the author: off the post's count until approved. */
function heldNotice(
	comment: FeedComment,
	onCountChange: ((delta: number) => void) | undefined
) {
	if (comment.awaitingApproval) {
		onCountChange?.(-1);
		toast.success("Sent. It shows once the author approves it.");
	}
}

/** Comment thread of a feed post with a composer (load_comments + post_comment). */
export function Comments({
	postId,
	postAuthor = null,
	onCountChange,
	layout = "inline",
}: {
	postId: string;
	/** Who wrote the post: their comments get a badge, their likes a mark. */
	postAuthor?: AuthorSummary | null;
	onCountChange?: (delta: number) => void;
	layout?: CommentsLayout;
}) {
	const queryClient = useQueryClient();
	const me = useMe();
	// On a post page the reply box lives in the floating composer.
	const floating = useComposer();
	const bar = layout === "page" ? floating : null;
	const invalidateMe = useInvalidateMe();
	const [draft, setDraft] = useState("");
	const draftNow = useRef(draft);
	draftNow.current = draft;
	const pictures = usePictureAttachments();
	const [editorKey, setEditorKey] = useState(0);
	const [focusComposer, setFocusComposer] = useState(false);
	const [reply, setReply] = useState<ReplyTarget | null>(null);
	/** Replies opened past the first two, per thread ("View N more replies"). */
	const [opened, setOpened] = useState<ReadonlyMap<string, number>>(
		() => new Map()
	);
	/** The viewer's own new replies: they show even in a folded thread. */
	const [mine, setMine] = useState<ReadonlySet<string>>(() => new Set());
	// A link to a reply (#comment-<id>) opens its thread.
	const [linked, setLinked] = useState("");
	useEffect(() => setLinked(window.location.hash.slice(1)), []);
	const comments = useQuery({
		queryFn: () =>
			api.get<CommentsData>(`/api/social/posts/${postId}/comments`),
		queryKey: commentsKey(postId),
	});
	const setItems = (fn: (items: FeedComment[]) => FeedComment[]) =>
		queryClient.setQueryData<CommentsData>(commentsKey(postId), (old) => ({
			...old,
			items: fn(old?.items ?? []),
		}));
	const restartEditor = (text: string, focus: boolean) => {
		// The editor takes its text once, so a new text starts it again.
		setDraft(text);
		setFocusComposer(focus);
		setEditorKey((k) => k + 1);
	};

	const attempt = useAttemptKey();
	const post = useMutation<
		PostedComment,
		Error,
		CommentBody,
		SentComment | undefined
	>({
		mutationFn: (body) =>
			api.post<PostedComment>(`/api/social/posts/${postId}/comments`, body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error, _body, sent) => {
			attempt.settle(error);
			if (sent) {
				setItems((prev) => prev.filter((c) => c.id !== sent.pendingId));
				onCountChange?.(-1);
				// The text comes back to the box, unless a new one was started.
				const empty = !draftNow.current && pictures.store.get().length === 0;
				pictures.store.putBack(sent.pictures, outcomeUncertain(error), empty);
				if (empty) {
					setReply(sent.reply);
					restartEditor(sent.draft, false);
				}
			}
			if (bar) {
				bar.dispatch({
					error: errorMessage(error, "Couldn't post your comment."),
					type: "failed",
				});
				return;
			}
			errorToast(error, "An error occurred while adding your comment.");
		},
		// Shown at once, greyed until the server has it (like Instagram).
		onMutate: async (body): Promise<SentComment | undefined> => {
			const viewer = me.data;
			if (!viewer) {
				return undefined;
			}
			await queryClient.cancelQueries({ queryKey: commentsKey(postId) });
			const items = comments.data?.items ?? [];
			const target = reply?.comment;
			const pending = pendingComment({
				author: viewerAuthor(viewer, items),
				message: body.content,
				postId,
				replyTo: target ? (target.replyTo ?? target.id) : null,
			});
			setItems((prev) => [...prev, pending]);
			setMine((s) => new Set(s).add(pending.id));
			onCountChange?.(1);
			bar?.dispatch({ type: "submit" });
			const sent: SentComment = {
				draft,
				pendingId: pending.id,
				pictures: pictures.store.take(),
				reply,
			};
			setReply(null);
			restartEditor("", false);
			window.requestAnimationFrame(() =>
				document
					.querySelector(`[data-comment-id="${pending.id}"]`)
					?.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" })
			);
			return sent;
		},
		onSuccess: ({ comment, reward }, _body, sent) => {
			attempt.reset();
			pictures.store.posted(sent?.pictures ?? []);
			setItems((prev) => {
				const rest = prev.filter(
					(c) => c.id !== sent?.pendingId && c.id !== comment.id
				);
				return [...rest, comment];
			});
			setMine((s) => new Set(s).add(comment.id));
			bar?.dispatch({ type: "sent" });
			heldNotice(comment, onCountChange);
			rewardToast(reward);
			if (reward) {
				invalidateMe();
			}
		},
	});

	const page = layout === "page";
	const items = comments.data?.items ?? [];
	const viewerId = me.data?.user.id;
	const gate = replyGate(comments.data?.rules, Boolean(me.data));

	const replyTo = (comment: FeedComment) => {
		// No mention of yourself on a reply to your own comment.
		const mention =
			comment.author.id === viewerId ? "" : mentionOf(comment.author);
		setReply({ comment, mention });
		restartEditor(startReply(draft, reply?.mention ?? "", mention), true);
		if (bar) {
			requestComposerReply();
		}
	};
	const cancelReply = () => {
		if (reply) {
			restartEditor(stopReply(draft, reply.mention), false);
		}
		setReply(null);
	};
	const editDraft = (value: string) => {
		setDraft(value);
		bar?.dispatch({ type: "edit" });
	};
	const send = () => {
		const content = withPictures(draft, pictures.urls);
		if (bar) {
			const check = replyCheck(bar.state, content, COMMENT_MAX_LENGTH);
			if (!check.ok) {
				bar.dispatch({ error: check.reason, type: "failed" });
				return;
			}
		}
		if (!(content && pictures.ready)) {
			return;
		}
		post.mutate(reply ? { content, replyTo: reply.comment.id } : { content });
	};

	const box =
		layout === "sheet" ? (
			<SheetComposer
				autoFocus={focusComposer}
				draft={draft}
				editorKey={editorKey}
				onChange={editDraft}
				onSend={send}
				pictures={pictures}
				reply={reply}
			/>
		) : (
			<CommentBox compact={!page || bar !== null} {...pictures.dropZone}>
				<MarkdownEditor
					actions={
						<CommentBoxActions
							canSend={canSendDraft(draft, pictures)}
							hasDraft={draft.length > 0 || pictures.has || reply !== null}
							onCancel={() => {
								pictures.store.clear();
								setReply(null);
								restartEditor("", false);
							}}
							onSend={send}
							pending={false}
						/>
					}
					autoFocus={focusComposer}
					key={editorKey}
					minimal
					onChange={editDraft}
					placeholder={page ? "Add a comment…" : "Write a comment…"}
					rows={1}
					value={draft}
					{...pictureProps(pictures)}
				/>
			</CommentBox>
		);
	const signIn = bar ? (
		<SignInRequired
			action="comment"
			description="Sign in with Steam to comment."
			variant="bar"
		/>
	) : (
		<SignInPrompt action="comment" />
	);
	const composer = me.data ? (
		<GatedComposer gate={gate} sheet={layout === "sheet"}>
			{reply ? <ReplyingTo onCancel={cancelReply} target={reply} /> : null}
			{box}
		</GatedComposer>
	) : (
		signIn
	);

	const item = (c: FeedComment, nested: boolean, threaded = false) => (
		<CommentItem
			canReply={gate.canReply}
			comment={c}
			key={c.id}
			layout={layout}
			nested={nested}
			onApproved={(approved) => {
				setItems((prev) => [...prev.filter((x) => x.id !== c.id), approved]);
				onCountChange?.(1);
			}}
			onDeleted={() => {
				setItems((prev) => prev.filter((x) => x.id !== c.id));
				// A held reply was never on the count.
				onCountChange?.(c.awaitingApproval ? 0 : -1);
			}}
			onReply={replyTo}
			postAuthor={postAuthor}
			reviewsReplies={gate.reviews}
			threaded={threaded}
			viewerIsPostAuthor={postAuthor !== null && viewerId === postAuthor.id}
		/>
	);

	// The first two replies of each group show; the rest open in place, ten
	// at a time (reply-fold.ts).
	const thread = ({ comment, replies }: CommentThread) => {
		const { shown, hidden, label, next } = foldReplies({
			linked,
			mine,
			opened: opened.get(comment.id),
			replies,
		});
		const fold = label ? (
			<button
				aria-expanded={hidden === 0}
				className="flex min-h-11 items-center font-semibold text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				data-tap=""
				onClick={(e) => {
					setOpened((m) => new Map(m).set(comment.id, next));
					if (hidden === 0) {
						// Hiding a long group: go back to its comment, not further down.
						const parent =
							e.currentTarget.closest("li")?.previousElementSibling;
						window.requestAnimationFrame(() =>
							parent?.scrollIntoView({
								behavior: scrollBehavior(),
								block: "nearest",
							})
						);
					}
				}}
				type="button"
			>
				{label}
			</button>
		) : null;
		return [
			item(comment, false, replies.length > 0),
			replies.length > 0 ? (
				<li
					className={cn(
						"relative before:absolute before:bottom-2 before:w-0.5 before:rounded-full before:bg-foreground/15",
						REPLY_INDENT[layout],
						REPLY_LINE[layout]
					)}
					key={`${comment.id}-replies`}
				>
					<ul aria-label={`Replies to ${comment.author.name}`}>
						{shown.map((r) => item(r, true))}
					</ul>
					{fold}
				</li>
			) : null,
		];
	};

	const list = (
		<QueryView
			data={comments.data?.items}
			empty={
				// On the post page the comment box is the invitation.
				page ? null : (
					<p
						className={cn(
							"text-muted-foreground",
							layout === "sheet"
								? "px-4 py-8 text-center text-sm"
								: "py-1 text-xs"
						)}
					>
						No comments yet.
					</p>
				)
			}
			error={comments.error}
			errorTitle="Couldn't load comments"
			isEmpty={(rows) => rows.length === 0}
			label="Loading comments"
			loading={comments.isPending}
			onRetry={() => comments.refetch()}
			sample={SAMPLE_FEED_COMMENTS}
		>
			{(rows) => (
				<ul
					className={cn(
						page ? "space-y-1" : "space-y-0.5",
						layout === "sheet" && "py-2"
					)}
				>
					{groupThreads(rows).flatMap(thread)}
				</ul>
			)}
		</QueryView>
	);

	if (layout === "sheet") {
		return (
			<>
				<SheetBody>{list}</SheetBody>
				<SheetFooter>{composer}</SheetFooter>
			</>
		);
	}

	if (page) {
		const shownCount = items.filter((c) => !c.awaitingApproval).length;
		const pageComposer = bar ? (
			<ComposerReply>{composer}</ComposerReply>
		) : (
			composer
		);
		// Its own section under the post, like replies under a post on X:
		// a heading with the count, then the thread. The composer is the
		// floating one at the bottom of the page (or here, without one).
		return (
			<section
				aria-labelledby={`${POST_COMMENTS_ID}-title`}
				className="scroll-mt-24"
				id={POST_COMMENTS_ID}
			>
				<h2
					className="flex items-baseline gap-2 px-4 pb-3 font-bold text-lg"
					id={`${POST_COMMENTS_ID}-title`}
				>
					Comments
					{shownCount > 0 ? (
						<span className="font-semibold text-muted-foreground text-sm tabular-nums">
							{shownCount}
						</span>
					) : null}
				</h2>
				{pageComposer}
				<div className="mt-2">{list}</div>
			</section>
		);
	}

	return (
		<div className="space-y-2">
			{list}
			{composer}
		</div>
	);
}
