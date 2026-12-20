import type { Metadata } from "next";

import { ClimbBoardSection } from "@/components/arcade/climb/climb-board";
import { ClimbGame } from "@/components/arcade/climb/climb-game";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"The Climb: a browser tower game with TF2 mercs. A new daily tower at 00:00 UTC, the same for everyone, and a leaderboard of the best floors today and all time.",
	path: "/arcade/climb",
	title: "The Climb",
});

export default function ClimbPage() {
	return (
		<PageContainer className="space-y-5">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "The Climb", path: "/arcade/climb" },
				])}
			/>
			<PageHeader
				description="Quick games between rounds. A new tower every day at 00:00 UTC."
				title="The Climb"
			/>
			<ClimbGame />
			<ClimbBoardSection />
		</PageContainer>
	);
}
