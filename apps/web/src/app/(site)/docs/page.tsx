import type { Metadata } from "next";

import { DocsArticle } from "@/components/docs/docs-article";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

/** The docs home (`content/docs/index.mdx` of the docs). */
export default function DocsHome() {
	return (
		<>
			<JsonLd data={breadcrumbList([{ name: "Docs", path: "/docs" }])} />
			<DocsArticle />
		</>
	);
}

export function generateMetadata(): Metadata {
	return pageMetadata({
		description:
			"The Titan player docs for our TF2 servers: getting started, rules, commands, formatting, the economy, the casino, progression, community, help and the API.",
		path: "/docs",
		title: "Docs",
	});
}
