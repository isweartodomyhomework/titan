// Our X account's posts over the official X API. X gives no free read access:
// it charges per post read, so each check asks only for posts newer than the
// last one it saw, and a check that finds none costs nothing. Off until the
// server has a token.
import { ENV } from "../../env.server";
import type { SourceItem, SourceState } from "./sources";

const API = "https://api.x.com/2";
const TIMEOUT_MS = 10_000;
/** The fewest the endpoint allows. */
const PAGE = 5;
const TITLE_MAX = 100;

export interface XDeps {
	xFetch?: (input: string, init: RequestInit) => Promise<Response>;
	xToken?: string;
}

async function get<T>(path: string, deps: XDeps): Promise<T> {
	const token = deps.xToken ?? ENV.X_API_BEARER_TOKEN;
	const res = await (deps.xFetch ?? fetch)(`${API}${path}`, {
		headers: { authorization: `Bearer ${token}` },
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) {
		throw new Error(`X answered ${res.status}.`);
	}
	return (await res.json()) as T;
}

interface XPost {
	created_at?: string;
	id: string;
	text: string;
}

const firstLine = (text: string): string => {
	const line = text.split("\n", 1)[0]?.trim() ?? "";
	return line.length > TITLE_MAX
		? `${line.slice(0, TITLE_MAX - 1).trimEnd()}…`
		: line;
};

export async function fetchXPosts(
	handle: string,
	state: SourceState,
	deps: XDeps
): Promise<{ items: SourceItem[]; next: Partial<SourceState> }> {
	let remoteId = state.remoteId ?? undefined;
	if (!remoteId) {
		const user = await get<{ data?: { id?: string } }>(
			`/users/by/username/${handle}`,
			deps
		);
		remoteId = user.data?.id;
		if (!remoteId) {
			throw new Error(`X has no account named ${handle}.`);
		}
	}
	const query = new URLSearchParams({
		exclude: "replies,retweets",
		max_results: String(PAGE),
		"tweet.fields": "created_at",
		...(state.sinceId ? { since_id: state.sinceId } : {}),
	});
	const page = await get<{ data?: XPost[]; meta?: { newest_id?: string } }>(
		`/users/${remoteId}/tweets?${query}`,
		deps
	);
	const items = (page.data ?? []).map((post) => ({
		excerpt: post.text,
		key: post.id,
		link: `https://x.com/${handle}/status/${post.id}`,
		publishedAt: post.created_at ? new Date(post.created_at) : null,
		title: firstLine(post.text) || "New post",
	}));
	return {
		items,
		next: {
			remoteId,
			sinceId: page.meta?.newest_id ?? state.sinceId ?? undefined,
		},
	};
}
