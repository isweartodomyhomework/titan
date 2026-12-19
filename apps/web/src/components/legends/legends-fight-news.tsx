"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

import {
	LEGENDS_NEWS_PATH,
	LEGENDS_NEWS_SLUG,
	legendsNewsFrom,
} from "./legends-fight-text";
import { LegendsHuntTime } from "./legends-hunt-time";

/** News comes a few times a day; a read a minute is plenty. */
const REFRESH_MS = 60_000;

/**
 * The fight's news: phase changes, filled and missed orders, the vote's
 * result and the final blow, as the site's "Return of the Legends" news bot
 * posted them (GET /api/social/bots/return-of-the-legends), newest first,
 * with a link to the bot's page for the rest.
 */
export function FightNews() {
	const { data, isError, isFetched } = useQuery({
		queryFn: async () => legendsNewsFrom(await api.get(LEGENDS_NEWS_PATH)),
		queryKey: ["legends", "news", LEGENDS_NEWS_PATH],
		refetchInterval: livePoll(REFRESH_MS),
		refetchIntervalInBackground: false,
		retry: 1,
	});
	const lines = data ?? [];
	const titleId = "rotl-news-title";
	let body = (
		<ul aria-busy="true" className="rotl-news-list">
			<li className="rotl-news-wait" />
			<li className="rotl-news-wait" />
		</ul>
	);
	if (isError) {
		body = <p className="rotl-board-empty">The news did not load.</p>;
	} else if (isFetched && lines.length === 0) {
		body = (
			<p className="rotl-board-empty">
				No news yet. Phase changes, filled orders and the final blow show up
				here as they happen.
			</p>
		);
	} else if (lines.length > 0) {
		body = (
			<ul className="rotl-news-list">
				{lines.map((line) => (
					<li className="rotl-news-item" key={line.id}>
						<LegendsHuntTime value={line.at} />
						<b className="rotl-news-title">{line.title}</b>
						<p className="rotl-news-text">{line.text}</p>
					</li>
				))}
			</ul>
		);
	}
	return (
		<section aria-labelledby={titleId} className="rotl-board-card rotl-news">
			<header className="rotl-board-head">
				<h4 id={titleId}>Fight news</h4>
				<Link
					className="rotl-board-link"
					href={`/bots/${LEGENDS_NEWS_SLUG}` as Route}
				>
					All news
					<ArrowRightIcon aria-hidden="true" className="size-4" />
				</Link>
			</header>
			{body}
		</section>
	);
}
