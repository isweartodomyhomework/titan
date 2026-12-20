// Titles: the weekly region owners and the titles of the day, who holds each
// now and who is leading the race for the next period.
import type { TitlesPage } from "@hype/contracts/titles";
import type { Metadata } from "next";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { TITLES_PATH } from "@/components/titles/query";
import { TitlesView } from "@/components/titles/titles-view";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Titles of the day and weekly region owners on Titan: who holds each title now and who leads the race for the next, worn beside the name on site and in game.",
	path: "/titles",
	title: "Titles",
});

export default async function TitlesRoute() {
	// With the page, so the plaques are there at first paint. If the API is
	// down the client view shows the error with a retry.
	const initial = await apiGet<TitlesPage>(TITLES_PATH).catch(() => null);
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: "Titles", path: "/titles" }])} />
			<PageHeader
				description="Be the best at something for a day and wear its title beside your name for the next one, here and in game."
				title="Titles"
			/>
			<TitlesView initial={initial} />
		</PageContainer>
	);
}
