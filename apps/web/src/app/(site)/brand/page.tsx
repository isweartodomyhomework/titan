import type { Metadata } from "next";

import { BrandKit } from "@/components/brand-kit/brand-kit";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer } from "@/components/site/page-header";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"The Titan brand kit: the sword logo, icon tiles, Titan blue and its colours, two typefaces, usage rules and wallpapers, free for videos, streams and press.",
	path: "/brand",
	title: "Brand kit",
});

export default function BrandPage() {
	return (
		<PageContainer className="space-y-14 md:space-y-20">
			<JsonLd data={breadcrumbList([{ name: "Brand kit", path: "/brand" }])} />
			<BrandKit />
		</PageContainer>
	);
}
