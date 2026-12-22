import type { Metadata } from "next";

import { WallPage } from "@/components/gallery/wall-page";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Screenshots and artwork from the Titan community, 2017 to today.",
	path: "/weare",
	title: "We are Titan",
});

export default async function WeArePage({
	searchParams,
}: {
	searchParams: Promise<{ photo?: string | string[] }>;
}) {
	const { photo } = await searchParams;
	return (
		<WallPage
			id="weare"
			photo={typeof photo === "string" ? photo : undefined}
		/>
	);
}
