// Title holders: every title held right now, who holds it and since when
// (#744). The home page's Title holders card shows the first few rows.
import {
	TITLE_HOLDERS_MAX_ROWS,
	TITLE_HOLDERS_PER_TITLE,
	type TitleHolderKind,
	type TitleHolders,
	type TitleHoldersRow,
} from "@hype/contracts/title-holders";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { TITLES_PATH } from "@/components/titles/query";
import {
	Holder,
	Since,
	TitleMark,
	TitleName,
	UnnamedHolders,
} from "@/components/titles/title-holders";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every Titan title held right now: season, legend and event titles, the weekly region owners and the titles of the day, with who holds each and since when.",
	path: "/titles/holders",
	title: "Title holders",
});

const KIND_LABEL: Record<TitleHolderKind, string> = {
	daily: "Title of the day",
	event: "Event title",
	leaderboard: "Leaderboard title",
	region: "Region owner this week",
	season: "Season title",
};

const playersWord = (count: number) =>
	count === 1 ? "1 player" : `${count} players`;

/** Holders not named: private profiles and those past the list. */
const hiddenHolders = (row: TitleHoldersRow) =>
	Math.max(0, row.count - row.holders.length);

function HolderRow({ row }: { row: TitleHoldersRow }) {
	const hidden = hiddenHolders(row);
	return (
		<li className="flex gap-3 rounded-2xl bg-muted/60 p-4">
			<TitleMark row={row} />
			<div className="min-w-0 flex-1">
				<div className="flex flex-wrap items-baseline gap-x-2">
					<TitleName className="text-base" row={row} />
					<span className="text-muted-foreground text-xs">
						{KIND_LABEL[row.kind]}
						{row.count > 1 ? `, ${playersWord(row.count)}` : null}
					</span>
				</div>
				<ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground text-sm">
					{row.holders.map((entry) => (
						<li
							className="flex min-w-0 items-center gap-1.5"
							key={entry.player.steamId}
						>
							<Holder entry={entry} large />
							<span aria-hidden="true">·</span>
							<Since iso={entry.since} />
						</li>
					))}
					{hidden > 0 ? (
						<li className="flex min-w-0 items-center gap-1.5">
							{row.holders.length > 0 ? (
								<span>and {playersWord(hidden)} more</span>
							) : (
								<>
									<UnnamedHolders count={hidden} />
									<span aria-hidden="true">·</span>
									<Since iso={row.since} />
								</>
							)}
						</li>
					) : null}
				</ul>
			</div>
		</li>
	);
}

export default async function TitleHoldersRoute() {
	const list = await apiGetForPage<TitleHolders>(`${TITLES_PATH}/holders`, {
		holders: TITLE_HOLDERS_PER_TITLE,
		limit: TITLE_HOLDERS_MAX_ROWS,
	});
	return (
		<PageContainer>
			<PageHeader
				description={
					<>
						Every title held right now, who holds it and since when. Earned
						titles stay with their holders; titles of the day and region owners
						move on with each race.{" "}
						<Link
							className="font-semibold text-brand-text hover:underline"
							href={"/titles" as Route}
						>
							See today&apos;s races
						</Link>
					</>
				}
				title="Title holders"
			/>
			{list.rows.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					Nobody holds a title right now.
				</p>
			) : (
				<ul className="space-y-2">
					{list.rows.map((row) => (
						<HolderRow key={row.id} row={row} />
					))}
				</ul>
			)}
		</PageContainer>
	);
}
