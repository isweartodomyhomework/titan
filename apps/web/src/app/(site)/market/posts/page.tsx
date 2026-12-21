import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

import {
	BOARD_HREF,
	MY_POSTS_HREF,
} from "@/components/market/posts/board-query";

type Search = Record<string, string | string[] | undefined>;

interface Props {
	searchParams: Promise<Search>;
}

/** The board's filters an old link may carry: the Outpost reads the same. */
const FILTER_KEYS = [
	"q",
	"quality",
	"sort",
	"fulfil",
	"item",
	"itemName",
	"has",
	"hasName",
	"wants",
	"wantsName",
	"user",
	"userName",
] as const;

/**
 * Trade posts moved into the Outpost, the one trading page (#1356). The old
 * board and "your posts" send every link there, filters and all; each post
 * keeps its own page (/market/posts/<code>).
 */
export default async function TradePostsPage({ searchParams }: Props) {
	const search = await searchParams;
	const one = (value: string | string[] | undefined) =>
		(Array.isArray(value) ? value[0] : value) ?? "";
	if (one(search.scope) === "mine") {
		permanentRedirect(MY_POSTS_HREF as Route);
	}
	const query = new URLSearchParams();
	for (const key of FILTER_KEYS) {
		const value = one(search[key]);
		if (value) {
			query.set(key, value);
		}
	}
	const rest = query.toString();
	permanentRedirect((rest ? `${BOARD_HREF}&${rest}` : BOARD_HREF) as Route);
}
