// Forum notifications (legacy sender_name "Titan.TF Forum", sender_id "BOT")
// and the forum's posts in Discord.
import { NotificationModel } from "@hype/db";
import { toPlainText } from "../../lib/sanitize";
import { cardMessage } from "../discord-feeds/card";
import { postInBackground } from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";
import type { ClientSession, ObjectId } from "./mongo";

type IdLike = string | ObjectId;

export type ForumNotificationType =
	| "forum.comment"
	| "forum.comment.like"
	| "forum.mention"
	| "forum.reaction"
	| "forum.reply";

export interface ForumNotificationInput {
	commentId?: IdLike;
	message: string;
	recipientId: IdLike;
	senderId?: IdLike;
	threadId: IdLike;
	title: string;
	type: ForumNotificationType;
}

export const threadHref = (threadId: IdLike, commentId?: IdLike) =>
	`/forum/thread/${String(threadId)}${commentId ? `#comment-${String(commentId)}` : ""}`;

/** Plain-text quote of at most `max` characters, ending in "…" when cut. */
export function quote(md: string, max = 100): string {
	const text = toPlainText(md);
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export async function notifyForum(
	inputs: ForumNotificationInput[],
	session?: ClientSession | null
): Promise<void> {
	const docs = inputs
		.filter((n) => !n.senderId || String(n.senderId) !== String(n.recipientId))
		.map((n) => ({
			category: "forum" as const,
			message: n.message,
			payload: {
				commentId: n.commentId ? String(n.commentId) : undefined,
				href: threadHref(n.threadId, n.commentId),
				threadId: String(n.threadId),
			},
			recipientId: n.recipientId,
			senderId: n.senderId,
			title: n.title,
			type: n.type,
		}));
	if (docs.length > 0) {
		await NotificationModel.insertMany(docs, { session: session ?? undefined });
	}
}

/** A new thread, or a reply, in the forum's Discord channel (if one is set). */
export function postThreadToDiscord(thread: {
	authorName: string;
	id: IdLike;
	message: string;
	title: string;
}): void {
	postInBackground(
		"forum",
		`thread:${String(thread.id)}`,
		cardMessage({
			author: "New forum thread",
			description: discordText(quote(thread.message, 300), 600),
			footer: `by ${thread.authorName}`,
			title: discordText(thread.title, 256),
			url: threadHref(thread.id),
		})
	);
}

export function postReplyToDiscord(reply: {
	authorName: string;
	commentId: IdLike;
	content: string;
	threadId: IdLike;
	threadTitle: string;
}): void {
	postInBackground(
		"forum",
		`comment:${String(reply.commentId)}`,
		cardMessage({
			author: "New forum reply",
			description: discordText(quote(reply.content, 300), 600),
			footer: `by ${reply.authorName}`,
			title: discordText(reply.threadTitle, 256),
			url: threadHref(reply.threadId, reply.commentId),
		})
	);
}
