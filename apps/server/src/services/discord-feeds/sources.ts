// Outside news the community Discord follows: TF2's own blog, our Steam group
// and our X account. Each is checked by a job and posted as a card. A feed
// with no webhook is off: it is not fetched and nothing is written down. The
// first check after a feed is switched on only notes what is there, so
// turning it on never fills the channel with old news.
import {
	type DiscordFeed,
	DiscordFeedPostModel,
	DiscordFeedSourceModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { ENV } from "../../env.server";
import type { FetchDeps } from "../social/news/fetch";
import { fetchFeed } from "../social/news/ingest";
import { cardMessage } from "./card";
import { type PostDeps, postToFeed } from "./post";
import { discordText } from "./text";
import { feedWebhook } from "./webhooks";
import { fetchXPosts, type XDeps } from "./x-posts";

export const TF2_NEWS_URL = "https://www.teamfortress.com/rss.xml";
export const STEAM_GROUP_URL =
	"https://steamcommunity.com/groups/titantf/rss/";
export const X_HANDLE = "titan_tf";

/** Older than this is never posted, whatever the source says is new. */
export const NEWS_MAX_AGE_MS = 3 * 24 * 60 * 60_000;
/** Cards one check may post to one channel. */
export const NEWS_MAX_PER_CHECK = 5;
/** Failed checks in a row before staff are told (an hour). */
export const NEWS_FAILING_AFTER = 6;

export interface SourceItem {
	excerpt: string;
	key: string;
	link: string;
	publishedAt: Date | null;
	title: string;
}

/** What a source remembers between checks. */
export interface SourceState {
	etag?: string | null;
	failures?: number;
	lastModified?: string | null;
	primedAt?: Date | null;
	remoteId?: string | null;
	sinceId?: string | null;
}

export interface Reading {
	items: SourceItem[];
	/** Saved once the items are handled. */
	next: Partial<SourceState>;
}

export interface SourceDeps extends XDeps {
	fetchDeps?: FetchDeps;
	signal?: AbortSignal;
}

export interface Source {
	author: string;
	feed: DiscordFeed;
	footer: string;
	/** False when a setting other than the webhook is missing. */
	ready: (deps: SourceDeps) => boolean;
	read: (state: SourceState, deps: SourceDeps) => Promise<Reading>;
}

const rss = (url: string) => ({
	read: async (state: SourceState, deps: SourceDeps): Promise<Reading> => {
		const result = await fetchFeed(url, {
			deps: deps.fetchDeps,
			etag: state.etag,
			lastModified: state.lastModified,
			signal: deps.signal,
		});
		if (result.notModified) {
			return { items: [], next: {} };
		}
		return {
			items: result.feed.items.map((item) => ({
				excerpt: item.excerpt,
				key: item.guid || item.link,
				link: item.link,
				publishedAt: item.publishedAt,
				title: item.title,
			})),
			next: { etag: result.etag, lastModified: result.lastModified },
		};
	},
	ready: () => true,
});

export const SOURCES: readonly Source[] = [
	{
		author: "Team Fortress 2",
		feed: "tf2-news",
		footer: "teamfortress.com",
		...rss(TF2_NEWS_URL),
	},
	{
		author: "Steam group",
		feed: "steam-group",
		footer: "Steam group",
		...rss(STEAM_GROUP_URL),
	},
	{
		author: `@${X_HANDLE} on X`,
		feed: "x",
		footer: "X",
		read: (state, deps) => fetchXPosts(X_HANDLE, state, deps),
		ready: (deps) => Boolean(deps.xToken ?? ENV.X_API_BEARER_TOKEN),
	},
];

const EXCERPT_MAX = 500;

export function sourceCard(source: Source, item: SourceItem) {
	return cardMessage({
		author: source.author,
		description: item.excerpt
			? discordText(item.excerpt, EXCERPT_MAX)
			: undefined,
		footer: source.footer,
		timestamp: item.publishedAt ?? undefined,
		title: discordText(item.title, 256),
		url: item.link,
	});
}

/** Marks items as old so they are never posted. */
async function skipItems(feed: DiscordFeed, items: SourceItem[], now: Date) {
	if (items.length === 0) {
		return;
	}
	await DiscordFeedPostModel.bulkWrite(
		items.map((item) => ({
			updateOne: {
				filter: { feed, key: item.key },
				update: {
					$setOnInsert: {
						createdAt: now,
						staleAt: now,
						state: "skipped",
						updatedAt: now,
					},
				},
				upsert: true,
			},
		})),
		{ ordered: false }
	).catch((error: unknown) => {
		// Two replicas marking the same item: it is marked either way.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	});
}

export interface SourceCheck {
	error?: string;
	failures: number;
	feed: DiscordFeed;
	posted: number;
	status: "failed" | "off" | "ok" | "primed";
}

/** One check of one source. Never throws for a source that does not answer. */
export async function checkSource(
	source: Source,
	deps: SourceDeps & PostDeps = {}
): Promise<SourceCheck> {
	const { feed } = source;
	const webhook =
		deps.webhook === undefined ? feedWebhook(feed) : deps.webhook;
	if (!(webhook && source.ready(deps))) {
		return { failures: 0, feed, posted: 0, status: "off" };
	}
	const now = deps.now ?? new Date();
	const state: SourceState =
		(await DiscordFeedSourceModel.findOne({ feed }).lean()) ?? {};
	let reading: Reading;
	try {
		reading = await source.read(state, deps);
	} catch (error) {
		const failures = (state.failures ?? 0) + 1;
		await DiscordFeedSourceModel.updateOne(
			{ feed },
			{ $set: { checkedAt: now, failures } },
			{ upsert: true }
		);
		return {
			error: (error as Error).message,
			failures,
			feed,
			posted: 0,
			status: "failed",
		};
	}
	const oldest = now.getTime() - NEWS_MAX_AGE_MS;
	const recent = state.primedAt
		? reading.items.filter(
				(i) => i.publishedAt && i.publishedAt.getTime() > oldest
			)
		: [];
	const known = new Set(
		(
			await DiscordFeedPostModel.find({
				feed,
				key: { $in: recent.map((i) => i.key) },
			})
				.select("key")
				.lean()
		).map((row) => row.key)
	);
	const fresh = recent.filter((i) => !known.has(i.key));
	// Sources list newest first: keep the newest, post them oldest first.
	const picked = fresh.slice(0, NEWS_MAX_PER_CHECK).reverse();
	let posted = 0;
	for (const item of picked) {
		// biome-ignore lint/performance/noAwaitInLoops: the channel reads in order
		const result = await postToFeed(
			feed,
			item.key,
			sourceCard(source, item),
			{},
			deps
		);
		posted += result === "sent" || result === "queued" ? 1 : 0;
	}
	const pickedKeys = new Set(picked.map((i) => i.key));
	await skipItems(
		feed,
		reading.items.filter((i) => !pickedKeys.has(i.key)),
		now
	);
	await DiscordFeedSourceModel.updateOne(
		{ feed },
		{
			$set: {
				...reading.next,
				checkedAt: now,
				failures: 0,
				primedAt: state.primedAt ?? now,
			},
		},
		{ upsert: true }
	);
	return {
		failures: 0,
		feed,
		posted,
		status: state.primedAt ? "ok" : "primed",
	};
}

/** The job: every source in turn. */
export async function checkSources(
	deps: SourceDeps & PostDeps = {}
): Promise<SourceCheck[]> {
	const checks: SourceCheck[] = [];
	for (const source of SOURCES) {
		if (deps.signal?.aborted) {
			break;
		}
		// biome-ignore lint/performance/noAwaitInLoops: three polite requests, one at a time
		checks.push(await checkSource(source, deps));
	}
	return checks;
}
