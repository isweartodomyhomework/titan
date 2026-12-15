import type { Metadata } from "next";

import { WallPage } from "@/components/gallery/wall-page";

export const metadata: Metadata = {
	description:
		"Screenshots and artwork from the Titan community, 2017 to today.",
	title: "We are Titan",
};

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
