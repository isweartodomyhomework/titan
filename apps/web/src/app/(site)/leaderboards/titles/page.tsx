import {
	TITLES_BOARD_MAX_ROWS,
	type TitlesBoard,
} from "@hype/contracts/titles-board";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { Num } from "@/components/core/num";
import { PageHeader } from "@/components/site/page-header";
import { TitlesBoardTable } from "@/components/titles/titles-board-table";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"The Titan players who earned the most titles of the day and region owner titles.",
	path: "/leaderboards/titles",
	title: "Most titles",
});

export default async function TitlesLeaderboardPage() {
	const board = await apiGetForPage<TitlesBoard>("/api/titles/board", {
		limit: TITLES_BOARD_MAX_ROWS,
	});
	return (
		<>
			<PageHeader
				description={
					<>
						Every day or week a player held a title counts once. Ties go to the
						rarer title, then to whoever got there first.{" "}
						<Link
							className="font-semibold text-brand-text hover:underline"
							href={"/titles" as Route}
						>
							See today&apos;s races
						</Link>
					</>
				}
				title="Most titles"
			/>
			{board.me ? (
				<p className="mb-4 text-muted-foreground text-sm">
					{board.me.place === null ? (
						"You have not earned a title yet."
					) : (
						<>
							You are{" "}
							<span className="font-bold text-foreground">
								#<Num value={board.me.place} />
							</span>{" "}
							with <Num value={board.me.count} />{" "}
							{board.me.count === 1 ? "title" : "titles"}.
						</>
					)}
				</p>
			) : null}
			<TitlesBoardTable rows={board.rows} />
		</>
	);
}
