import type { Metadata } from "next";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { CommandsTable } from "@/components/servers/commands-table";
import type { CommandItem } from "@/components/servers/types";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import { type PageSearchParams, searchQueryOf } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every chat command on Titan's Team Fortress 2 servers in one searchable table: the command, its aliases and what it does. Search by name, alias or description.",
	path: "/commands",
	title: "Commands",
});

export default async function CommandsPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const [{ items }, params] = await Promise.all([
		apiGet<{ items: CommandItem[] }>("/api/servers/commands"),
		searchParams,
	]);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([{ name: "Commands", path: "/commands" }])}
			/>
			<PageHeader
				description="Every chat command available on our game servers."
				title="Commands"
			/>
			<CommandsTable items={items} query={searchQueryOf(params)} />
		</PageContainer>
	);
}
