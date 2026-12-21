// Who liked a post: the Likes list behind a post's like count (#800). The
// players the viewer follows come first (all of them, on the first page), then
// everyone else, newest like first in each. Each row says whether the viewer
// follows that player and whether they follow the viewer, as the follow lists
// do. Players blocked either way and deleted accounts are left out.

import type { PostLikesPage } from "@hype/contracts/follows";
import { mongoose, PostLikeModel } from "@hype/db";
import { createdIsoOf } from "@hype/db/lib/created-at";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";

import { type AuthorSummary, loadAuthors } from "./authors";
import { blockedEitherWay } from "./block-checks";
import { viewerLinks } from "./follow-lists";
import { followeeIds } from "./follows";
import { getVisiblePost } from "./posts";
import type { Viewer } from "./viewer";

type ObjectId = mongoose.Types.ObjectId;

interface LikeRow {
	_id: ObjectId;
	createdAt: Date;
	userId: ObjectId;
}

export async function listPostLikers(
	postId: string,
	page: { cursor?: string; limit: number },
	viewer: Viewer | null
): Promise<PostLikesPage<AuthorSummary>> {
	const post = await getVisiblePost(postId, viewer);
	const followed = viewer
		? await followeeIds(new mongoose.Types.ObjectId(viewer.id))
		: [];
	const firstPage = !page.cursor;
	const [mine, docs] = await Promise.all([
		firstPage && followed.length > 0
			? PostLikeModel.find({ postId: post._id, userId: { $in: followed } })
					.sort({ createdAt: -1, _id: -1 })
					.lean<LikeRow[]>()
			: Promise.resolve([] as LikeRow[]),
		PostLikeModel.find({
			postId: post._id,
			...(followed.length > 0 ? { userId: { $nin: followed } } : {}),
			...cursorFilter(page.cursor, "createdAt", -1),
		})
			.sort({ createdAt: -1, _id: -1 })
			.limit(page.limit + 1)
			.lean<LikeRow[]>(),
	]);
	const rest = cursorPage(docs, page.limit, (d) => ({
		id: d._id,
		v: d.createdAt,
	}));
	const rows = [...mine, ...rest.items];
	const ids = rows.map((r) => r.userId);
	const [cards, links, blocked] = await Promise.all([
		loadAuthors(ids),
		viewerLinks(viewer, ids),
		blockedEitherWay(viewer?.id, ids),
	]);
	const items = rows.flatMap((row) => {
		const id = String(row.userId);
		const player = cards.get(id);
		return player && !blocked.has(id)
			? [
					{
						followsYou: links.followsYou.has(id),
						following: links.following.has(id),
						likedAt: createdIsoOf(row),
						player,
					},
				]
			: [];
	});
	return { items, nextCursor: rest.nextCursor };
}
