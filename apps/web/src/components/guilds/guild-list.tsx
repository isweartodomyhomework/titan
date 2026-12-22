"use client";

import type { GuildRankingBoard, GuildSummary } from "@hype/contracts/guilds";
import type { PageResult } from "@hype/contracts/pagination";

import { BoardView } from "@/components/guilds-hq/board/board-view";
import { boardFromList } from "@/components/guilds-hq/live/board-from-list";
import { InfiniteEnd } from "@/components/site/infinite-list";
import { useEndless } from "@/components/site/use-endless";
import { listHref } from "@/lib/search-query";

const guildHref = (tag: string) => `/guilds/${encodeURIComponent(tag)}`;

/**
 * The guild leaderboard on /guilds (#873): the server renders the first
 * page, the next pages load as the list end nears the screen. The board
 * and search stay in the address; the page number does not.
 */
export function GuildList({
	board,
	first,
	limit,
	own,
	q,
}: {
	board: GuildRankingBoard;
	first: PageResult<GuildSummary>;
	limit: number;
	/** The viewer's guild, lit in the list (or pinned under it). */
	own: GuildSummary | null;
	q: string;
}) {
	const { items, lastPage, list } = useEndless<GuildSummary>({
		first,
		key: (g) => g.id,
		path: "/api/guilds",
		query: { board, limit, q: q || undefined },
		queryKey: ["guilds", "board"],
	});
	// A real link to the next page, so "Load more" works before the script.
	const next =
		lastPage && lastPage.page < lastPage.pages
			? listHref("/guilds", {
					board: board === "all" ? "all" : undefined,
					page: lastPage.page + 1,
					q,
				})
			: undefined;
	return (
		<div>
			<BoardView
				board={boardFromList(items, own, board)}
				hrefFor={guildHref}
				pinMine={!q}
				podium={first.page === 1 && !q}
				scoreLabel={board === "all" ? "Total XP" : "Season score"}
			/>
			<InfiniteEnd
				count={items.length}
				nextHref={next}
				noun="guilds"
				query={list}
				skeletonClassName="h-10 rounded-lg"
			/>
		</div>
	);
}
