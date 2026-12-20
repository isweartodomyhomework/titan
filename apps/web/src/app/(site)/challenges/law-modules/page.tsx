import type { Metadata } from "next";

import { LawModulesTable } from "@/components/challenges/law-modules-table";
import type { LawModuleRow } from "@/components/challenges/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import { type PageSearchParams, searchQueryOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"The LAW modules Titan challenges use to detect progress in game on our TF2 servers: each module's ID, code, description and special parameters, searchable.",
	path: "/challenges/law-modules",
	title: "Titan LAW Modules",
});

export default async function LawModulesPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const [{ items }, params] = await Promise.all([
		apiGet<{ items: LawModuleRow[] }>("/api/challenges/law-modules"),
		searchParams,
	]);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Contracts", path: "/contracts" },
					{ name: "LAW Modules", path: "/challenges/law-modules" },
				])}
			/>
			<PageHeader
				description="Tracking modules challenges use to detect progress in-game, with their special parameters."
				title="Titan LAW Modules"
			/>
			<LawModulesTable modules={items} query={searchQueryOf(params)} />
		</PageContainer>
	);
}
