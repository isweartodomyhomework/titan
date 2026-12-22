import type { RichestLeaderboard } from "@hype/contracts/stats";
import type { Metadata } from "next";
import { RichestPodium } from "@/components/leaderboards/podium/board-podiums";
import { PageHeader } from "@/components/site/page-header";
import { RichestTable } from "@/components/stats/time-and-wealth-tables";
import { apiGetPublic } from "@/lib/api";
import { orNotFound } from "@/lib/page-read";
import { pageMetadata } from "@/lib/seo";

const API = "/api/stats/leaderboards/richest";
/** The API works the board out once an hour and serves it with a 60 s cache. */
const REVALIDATE = 60;

export const metadata: Metadata = pageMetadata({
	description:
		"The richest players on Titan by net worth: credits plus the value of their items.",
	path: "/leaderboards/richest",
	title: "Richest players",
});

export default async function RichestLeaderboardPage() {
	const data = await orNotFound(
		apiGetPublic<RichestLeaderboard>(API, {}, { revalidate: REVALIDATE })
	);
	return (
		<>
			<PageHeader
				description="Top 25 players by net worth: credits plus the store value of every item they own, the same figure as !networth in game. Players with a private profile or inventory are not listed. Updated every hour."
				title="Richest"
			/>
			<RichestPodium rows={data.items} />
			<RichestTable rows={data.items} />
		</>
	);
}
