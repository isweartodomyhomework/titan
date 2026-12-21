// Thread comments (legacy thread_comment.php, like_forum_comment.php,
// delete_forum_comment.php and the comment list of load_thread.php).
import type {
	ForumComment as CommentDto,
	CreateCommentResponse,
	ForumCommentList,
} from "@hype/contracts/forum";
import {
	FORUM_DELETED,
	FORUM_SCORE,
	type ForumComment,
	ForumCommentLikeModel,
	ForumCommentModel,
	ForumSubscriptionModel,
	ForumThreadModel,
} from "@hype/db";
import { cursorFilter, cursorPage, cursorRange } from "@hype/db/lib/pagination";
import { withTransaction } from "@hype/db/lib/tx";
import { logStaffAction, type StaffActor } from "../admin/logs";
import { mentionedUserIds } from "../core/mention-links";
import { blockedIdsOf, blockersAmong } from "../social/block-checks";
import { withFolds } from "../support/reported-comments";
import { assertNotArchived, NOT_ARCHIVED } from "./archive";
import {
	authorOf,
	type ForumAuthor,
	loadAuthors,
	loadPostCounts,
} from "./authors";
import { isLegacyComment, renderCommentHtml } from "./comment-html";
import { findComment } from "./comment-likes";
import { commentNotFound, ForumError } from "./errors";
import {
	buildRenderContext,
	extractReplyToken,
	type RenderContext,
} from "./format";
import { type ObjectId, Types } from "./mongo";
import {
	type ForumNotificationInput,
	notifyForum,
	postReplyToDiscord,
	quote,
} from "./notify";
import { forumDeleteAction, forumDeletedFields, removalXp } from "./removal";
import { claimDailyForumReward } from "./rewards";
import { findThread, idFilter, isMod, type Viewer } from "./shared";
import { ensureSubscribed } from "./threads";

export type { ForumComment as CommentDto } from "@hype/contracts/forum";
export {
	COMMENT_HTML_MAX_CHARS,
	COMMENT_HTML_MAX_ENTRIES,
	COMMENT_HTML_TTL_MS,
	clearCommentHtmlCache,
	commentHtmlCacheSize,
	renderCommentHtml,
} from "./comment-html";
export {
	COMMENT_LIKE_NOTIFY_WINDOW_MS,
	toggleCommentLike,
} from "./comment-likes";

type CommentDoc = ForumComment & { _id: ObjectId };

function toDto(
	c: CommentDoc,
	ctx: RenderContext,
	authors: Map<string, ForumAuthor>,
	posts: Map<string, number>,
	liked: Set<string>,
	viewer: Viewer | null
): CommentDto {
	return {
		author: {
			...authorOf(authors, c.authorId),
			posts: posts.get(String(c.authorId)) ?? 0,
		},
		canDelete: Boolean(
			viewer && (String(c.authorId) === viewer.id || isMod(viewer))
		),
		createdAt: new Date(c.createdAt).toISOString(),
		html: renderCommentHtml(c, ctx),
		id: String(c._id),
		legacyId: typeof c.legacyId === "number" ? c.legacyId : null,
		liked: liked.has(String(c._id)),
		likes: c.likeCount ?? 0,
		parentId: c.parentId ? String(c.parentId) : null,
		replies: [],
	};
}

async function hydrate(
	docs: CommentDoc[],
	viewer: Viewer | null
): Promise<CommentDto[]> {
	if (docs.length === 0) {
		return [];
	}
	const authorIds = docs.map((d) => d.authorId);
	const [authors, posts, ctx, likes] = await Promise.all([
		loadAuthors(authorIds),
		loadPostCounts(authorIds),
		buildRenderContext(
			docs.map((d) => d.message),
			docs.filter(isLegacyComment).map((d) => d.message)
		),
		viewer
			? ForumCommentLikeModel.find({
					commentId: { $in: docs.map((d) => d._id) },
					userId: new Types.ObjectId(viewer.id),
				})
					.select({ commentId: 1 })
					.lean()
			: Promise.resolve([]),
	]);
	const liked = new Set(likes.map((l) => String(l.commentId)));
	return docs.map((d) => toDto(d, ctx, authors, posts, liked, viewer));
}

/** Top-level comments per page when the client does not ask (old clients). */
export const COMMENTS_DEFAULT_LIMIT = 100;
export const COMMENTS_MAX_LIMIT = 100;
/** Replies loaded for one page of top-level comments. */
export const COMMENTS_MAX_REPLIES = 1000;

/**
 * One page of top-level comments (date ASC, cursor) with their replies (one
 * level, date ASC). `total` counts every top-level comment of the thread.
 * Reads are bounded by the page: the old list loaded, hydrated and rendered up
 * to 2,000 comments per request and silently dropped the rest.
 */
const THREAD_PAGE_INDEX = {
	threadId: 1,
	deleted: 1,
	parentId: 1,
	createdAt: 1,
	_id: 1,
} as const;

export async function listComments(
	param: string,
	viewer: Viewer | null,
	page: { cursor?: string; limit?: number } = {}
): Promise<ForumCommentList> {
	const thread = await findThread(param);
	const limit = Math.min(
		Math.max(page.limit ?? COMMENTS_DEFAULT_LIMIT, 1),
		COMMENTS_MAX_LIMIT
	);
	const topFilter = {
		deleted: FORUM_DELETED.none,
		parentId: null,
		threadId: thread._id,
	};
	const [docs, total, blocked] = await Promise.all([
		ForumCommentModel.find({
			...topFilter,
			...cursorRange(page.cursor, "createdAt", 1),
			...cursorFilter(page.cursor, "createdAt", 1),
		})
			.sort({ createdAt: 1, _id: 1 })
			// Pin the per-thread index: the planner can pick the staff console's
			// all-threads index and walk other threads' comments.
			.hint(THREAD_PAGE_INDEX)
			.limit(limit + 1)
			.lean<CommentDoc[]>(),
		ForumCommentModel.countDocuments(topFilter),
		blockedIdsOf(viewer?.id),
	]);
	const pageRows = cursorPage(docs, limit, (d) => ({
		id: d._id,
		v: d.createdAt,
	}));
	const { nextCursor } = pageRows;
	// Comments by players the viewer blocked are left out (#216); the cursor
	// stays on the rows read, so a run of them is still paged past.
	const hidden = new Set(blocked.map(String));
	const shown = (d: CommentDoc) => !hidden.has(String(d.authorId));
	const top = pageRows.items.filter(shown);
	const replies = top.length
		? await ForumCommentModel.find({
				deleted: FORUM_DELETED.none,
				parentId: { $in: top.map((d) => d._id) },
			})
				.sort({ createdAt: 1, _id: 1 })
				.limit(COMMENTS_MAX_REPLIES)
				.lean<CommentDoc[]>()
				.then((rows) => rows.filter(shown))
		: [];
	const dtos = await withFolds(
		"forum_comment",
		await hydrate([...top, ...replies], viewer),
		viewer?.id ?? null
	);
	const items = dtos.slice(0, top.length);
	const byId = new Map(items.map((d) => [d.id, d]));
	for (const reply of dtos.slice(top.length)) {
		if (reply.parentId) {
			byId.get(reply.parentId)?.replies.push(reply);
		}
	}
	return { items, nextCursor, total };
}

async function findReplyParent(
	threadId: ObjectId,
	replyTo: string
): Promise<CommentDoc> {
	const filter = idFilter(replyTo);
	const parent = filter
		? await ForumCommentModel.findOne({
				...filter,
				deleted: FORUM_DELETED.none,
				threadId,
			}).lean<CommentDoc>()
		: null;
	if (!parent) {
		throw new ForumError(
			400,
			"INVALID_REPLY",
			"The comment you reply to no longer exists."
		);
	}
	return parent;
}

/**
 * Post a comment. Legacy rules: `!reply <id>` (or `replyTo`) nests under a
 * comment (one level), +15 trending score, auto-subscribe, notifications for
 * mentions / the replied-to author / subscribers, daily comment reward (3 gems).
 * New: thread must exist, not be deleted or locked.
 */
export async function createComment(
	viewer: Viewer & { steamId: string },
	param: string,
	input: { content: string; replyTo?: string | null }
): Promise<CreateCommentResponse> {
	const parsed = extractReplyToken(input.content);
	const content = parsed.content.trim();
	const replyTo = input.replyTo ?? parsed.replyTo;
	if (!content) {
		throw new ForumError(400, "EMPTY_COMMENT", "You cannot post nothing!");
	}
	const thread = await findThread(param);
	assertNotArchived(thread);
	if (thread.locked) {
		throw new ForumError(
			403,
			"THREAD_LOCKED",
			"This thread is locked. No further replies allowed."
		);
	}
	const parent = replyTo ? await findReplyParent(thread._id, replyTo) : null;
	const userId = new Types.ObjectId(viewer.id);
	const [authors, mentions] = await Promise.all([
		loadAuthors([userId]),
		mentionedUserIds(content),
	]);
	const me = authorOf(authors, userId);

	const { comment, reward } = await withTransaction(async (session) => {
		const now = new Date();
		const commentId = new Types.ObjectId();
		const doc: Record<string, unknown> = {
			_id: commentId,
			authorId: userId,
			createdAt: now,
			message: content,
			steamId: viewer.steamId,
			threadId: thread._id,
		};
		if (parent) {
			doc.parentId = parent.parentId ?? parent._id;
		}
		await ForumCommentModel.create([doc], { session });
		const bumped = await ForumThreadModel.updateOne(
			{
				...NOT_ARCHIVED,
				_id: thread._id,
				deleted: FORUM_DELETED.none,
				locked: false,
			},
			{
				$inc: { commentCount: parent ? 0 : 1, score: FORUM_SCORE.comment },
				$set: { lastActivityAt: now },
			},
			{ session }
		);
		if (bumped.matchedCount !== 1) {
			throw new ForumError(
				403,
				"THREAD_LOCKED",
				"This thread is locked. No further replies allowed."
			);
		}
		await ensureSubscribed(thread._id, userId, session);

		// One notification per recipient: reply > mention > subscriber.
		const notes = new Map<string, ForumNotificationInput>();
		const base = { commentId, senderId: userId, threadId: thread._id };
		const subscribers = await ForumSubscriptionModel.find({
			threadId: thread._id,
		})
			.select({ userId: 1 })
			.limit(5000)
			.session(session)
			.lean();
		for (const sub of subscribers) {
			notes.set(String(sub.userId), {
				...base,
				message: `${me.name} commented: "${quote(content)}"`,
				recipientId: sub.userId,
				title: "New Comment",
				type: "forum.comment",
			});
		}
		for (const mentioned of mentions) {
			notes.set(String(mentioned), {
				...base,
				message: `${me.name} has mentioned you in a forum comment.`,
				recipientId: mentioned,
				title: "New Mention",
				type: "forum.mention",
			});
		}
		if (parent) {
			notes.set(String(parent.authorId), {
				...base,
				message: `${me.name} replied to your comment: "${quote(content)}"`,
				recipientId: parent.authorId,
				title: "New Reply",
				type: "forum.reply",
			});
		}
		notes.delete(viewer.id);
		// Nobody who blocked the writer hears from them (#216).
		for (const blocker of await blockersAmong(userId, [...notes.keys()])) {
			notes.delete(blocker);
		}
		await notifyForum([...notes.values()], session);

		const claimed = await claimDailyForumReward(userId, "forumComment", {
			refId: String(commentId),
			session,
		});
		const created = await ForumCommentModel.findById(commentId)
			.session(session)
			.lean<CommentDoc>();
		if (!created) {
			throw commentNotFound();
		}
		return { comment: created, reward: claimed };
	});

	postReplyToDiscord({
		authorName: me.name,
		commentId: comment._id,
		content,
		threadId: thread._id,
		threadTitle: thread.title,
	});
	const [dto] = await hydrate([comment], viewer);
	if (!dto) {
		throw commentNotFound();
	}
	return { comment: dto, reward };
}

/**
 * Soft delete: author → 1, staff (mod+) → 2 (legacy: author only). A staff
 * delete records the staff member and is written to the staff log as `staff`.
 */
export async function deleteComment(
	viewer: Viewer,
	id: string,
	staff?: StaffActor,
	options: { reason?: string } = {}
): Promise<{ deleted: number }> {
	const comment = await findComment(id);
	// A reason marks a staff console removal: always 2, stored and logged.
	const asStaff = options.reason !== undefined && isMod(viewer);
	let deleted: number;
	if (String(comment.authorId) === viewer.id && !asStaff) {
		deleted = FORUM_DELETED.author;
	} else if (isMod(viewer)) {
		deleted = FORUM_DELETED.admin;
	} else {
		throw new ForumError(
			403,
			"FORBIDDEN",
			"You can only delete your own comments."
		);
	}
	await withTransaction(async (session) => {
		const res = await ForumCommentModel.updateOne(
			{ _id: comment._id, deleted: FORUM_DELETED.none },
			{ $set: forumDeletedFields(viewer, deleted, options.reason) },
			{ session }
		);
		if (res.modifiedCount !== 1) {
			throw commentNotFound();
		}
		if (deleted === FORUM_DELETED.admin) {
			await logStaffAction(
				staff ?? { id: viewer.id, name: viewer.id, steamId: viewer.steamId },
				forumDeleteAction(
					`forum comment ${String(comment._id)} by "${comment.steamId}" in thread ${String(comment.threadId)}`,
					options.reason
				),
				{ session }
			);
		}
		if (!comment.parentId) {
			await ForumThreadModel.updateOne(
				{ _id: comment.threadId, commentCount: { $gt: 0 } },
				{ $inc: { commentCount: -1 } },
				{ session }
			);
		}
	});
	await removalXp(viewer, deleted, "forum_comment", comment);
	return { deleted };
}
