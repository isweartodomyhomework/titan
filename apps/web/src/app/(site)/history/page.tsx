import type { Metadata } from "next";

import { WallPage } from "@/components/gallery/wall-page";

export const metadata: Metadata = {
	description:
		"Screenshots from the making of Titan: old versions of the site, the shop and the servers.",
	title: "Titan history",
};

export default async function HistoryPage({
	searchParams,
}: {
	searchParams: Promise<{ photo?: string | string[] }>;
}) {
	const { photo } = await searchParams;
	return (
		<WallPage
			id="history"
			photo={typeof photo === "string" ? photo : undefined}
		/>
	);
}
