// Legacy forum.php (list view: Overview / What's New / Recent / Trending / Top / Subscribed / Search).
import type { Metadata } from "next";

import {
	ForumListPage,
	type ForumSearchParams,
} from "@/components/forum/forum-list-page";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
	...pageMetadata({
		description: "Discussions, guides, suggestions and announcements.",
		path: "/forum",
		title: "Forum",
	}),
	alternates: {
		canonical: "./",
		types: { "application/rss+xml": "/api/forum/rss" },
	},
};

export default function ForumPage({
	searchParams,
}: {
	searchParams: ForumSearchParams;
}) {
	return <ForumListPage searchParams={searchParams} />;
}
