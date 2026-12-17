// Pages of the ranked feeds. Likes and comments move a post while someone
// scrolls, so the first page stores its order (FeedRanking) and the cursor
// walks along it: no post comes twice or is skipped. What a page shows is
// checked when it is read, so a removed post, a newly muted bot or a guild
// left meanwhile drops out.
import type { FeedScope } from "@hype/contracts/news";
import { FeedRankingModel, mongoose, PostModel } from "@hype/db";
import {
	decodeCursor,
	encodeCursor,
	InvalidCursorError,
} from "@hype/db/lib/pagination";

import { withFeedGuildRights } from "../guilds/posts";
import { feedFilter } from "./feed-filter";
import { rankForYou, rankTrending } from "./feed-ranking";
import {
	type FeedPost,
	POST_FIELDS,
	type PostLean,
	serializePosts,
} from "./posts";
import type { Viewer } from "./viewer";

const { ObjectId } = mongoose.Types;
type ObjectIdT = mongoose.Types.ObjectId;
type RankedScope = Extract<FeedScope, "foryou" | "trending">;

/** How long a visit can keep scrolling the order it started with. */
const KEEP_MS = 24 * 3_600_000;
/** Everyone who opens Trending within this time gets the same order. */
const TRENDING_FRESH_MS = 2 * 60_000;

interface Ranking {
	id: ObjectIdT;
	postIds: ObjectIdT[];
}

interface RankedPage {
	items: FeedPost[];
	nextCursor: string | null;
	threads: never[];
}

const END: RankedPage = { items: [], nextCursor: null, threads: [] };

export const isRanked = (scope: FeedScope | undefined): scope is RankedScope =>
	scope === "foryou" || scope === "trending";

/** Keeps an order for its next pages. */
async function store(
	scope: RankedScope,
	postIds: ObjectIdT[],
	userId: ObjectIdT | undefined
): Promise<Ranking> {
	const id = new ObjectId();
	await FeedRankingModel.create({
		_id: id,
		expiresAt: new Date(Date.now() + KEEP_MS),
		postIds,
		scope,
		userId,
	});
	return { id, postIds };
}

async function trending(): Promise<Ranking> {
	const recent = await FeedRankingModel.findOne({
		createdAt: { $gt: new Date(Date.now() - TRENDING_FRESH_MS) },
		scope: "trending",
		userId: null,
	})
		.sort({ createdAt: -1 })
		.lean<{ _id: ObjectIdT; postIds: ObjectIdT[] } | null>();
	return recent
		? { id: recent._id, postIds: recent.postIds }
		: store("trending", await rankTrending(), undefined);
}

/** The stored order a cursor continues and how far it got; null: it expired. */
async function resume(
	cursor: string,
	scope: RankedScope,
	userId: ObjectIdT | undefined
): Promise<{ from: number; ranking: Ranking } | null> {
	const at = decodeCursor(cursor);
	if (!(at && Number.isInteger(at.value) && Number(at.value) >= 0)) {
		throw new InvalidCursorError();
	}
	const doc = await FeedRankingModel.findOne({
		_id: new ObjectId(at.id),
		scope,
		// Nobody pages through somebody else's For You.
		userId: userId ?? null,
	}).lean<{ _id: ObjectIdT; postIds: ObjectIdT[] } | null>();
	return doc
		? {
				from: Number(at.value),
				ranking: { id: doc._id, postIds: doc.postIds },
			}
		: null;
}

/** One page of Trending or For You. Signed out, For You is Trending. */
export async function listRankedFeed(
	q: { cursor?: string; limit: number; scope: RankedScope },
	viewer: Viewer | null
): Promise<RankedPage> {
	const forYou = q.scope === "foryou" && viewer ? viewer : null;
	const scope = forYou ? "foryou" : "trending";
	const userId = forYou ? new ObjectId(forYou.id) : undefined;
	let from = 0;
	let ranking: Ranking;
	if (q.cursor) {
		const at = await resume(q.cursor, scope, userId);
		if (!at) {
			return END;
		}
		({ from, ranking } = at);
	} else {
		ranking = forYou
			? await store("foryou", await rankForYou(forYou), userId)
			: await trending();
	}
	const { filter, options } = await feedFilter({ scope }, viewer);
	const readable = await PostModel.find(
		{ ...filter, _id: { $in: ranking.postIds.slice(from) } },
		"_id",
		options
	).lean<{ _id: ObjectIdT }[]>();
	const shown = new Set(readable.map((doc) => String(doc._id)));
	const page = ranking.postIds
		.map((id, at) => ({ at, id: String(id) }))
		.filter(({ at, id }) => at >= from && shown.has(id))
		.slice(0, q.limit + 1);
	const rest = page.length > q.limit ? page.pop() : undefined;
	const docs = await PostModel.find(
		{ ...filter, _id: { $in: page.map((entry) => entry.id) } },
		POST_FIELDS,
		options
	).lean<PostLean[]>();
	const place = new Map(page.map((entry) => [entry.id, entry.at]));
	docs.sort(
		(a, b) => (place.get(String(a._id)) ?? 0) - (place.get(String(b._id)) ?? 0)
	);
	return {
		items: await withFeedGuildRights(
			docs,
			await serializePosts(docs, viewer),
			viewer
		),
		nextCursor: rest ? encodeCursor(rest.at, ranking.id) : null,
		threads: [],
	};
}
