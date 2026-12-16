/*
 * How a comment's replies fold (plain functions, unit-tested): the first two
 * show, the rest open in place ten at a time behind "View N more replies",
 * then fold again with "Hide replies". The viewer's own new replies always
 * show.
 */

/** Replies a group shows before it folds. */
export const FIRST_REPLIES = 2;
/** Replies each "View N more replies" tap adds. */
export const MORE_REPLIES = 10;

export const moreRepliesLabel = (n: number) =>
	`View ${n} more ${n === 1 ? "reply" : "replies"}`;

export interface ReplyFold<T> {
	/** How many are folded away. */
	hidden: number;
	/** The fold button's text, or null when there is none. */
	label: string | null;
	/** What `opened` becomes when the fold button is tapped. */
	next: number;
	/** The replies on screen, oldest first. */
	shown: T[];
}

/**
 * The replies of one group on screen. `opened`: replies opened past the
 * first two (undefined: never tapped). A linked reply in the group opens it
 * all until the fold is tapped.
 */
export function foldReplies<T extends { id: string }>({
	linked = "",
	mine,
	opened,
	replies,
}: {
	/** The id in the address (#comment-<id>), if any. */
	linked?: string;
	mine: ReadonlySet<string>;
	opened: number | undefined;
	replies: readonly T[];
}): ReplyFold<T> {
	const linkedHere = replies.some((r) => linked === `comment-${r.id}`);
	const extra = opened ?? (linkedHere ? replies.length : 0);
	const shown = replies.filter(
		(r, i) => i < FIRST_REPLIES + extra || mine.has(r.id)
	);
	const hidden = replies.length - shown.length;
	if (hidden > 0) {
		return {
			hidden,
			label: moreRepliesLabel(hidden),
			next: extra + MORE_REPLIES,
			shown,
		};
	}
	const canHide = replies.length > FIRST_REPLIES && extra > 0;
	return {
		hidden,
		label: canHide ? "Hide replies" : null,
		next: 0,
		shown,
	};
}
