import type { Metadata } from "next";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { CoinflipHistory } from "@/components/coinflip/coinflip-history";
import { COINFLIP_LINKS } from "@/components/coinflip/nav";
import type { CoinflipSummary, CursorPage } from "@/components/coinflip/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every finished coinflip on Titan: the pot, both players, the winning side and the winner, with the hash of each flip linked to its fairness check.",
	path: "/arcade/coinflips/history",
	title: "Coinflip history",
});

export default async function CoinflipHistoryPage() {
	const initial = await apiGetOrNull<CursorPage<CoinflipSummary>>(
		"/api/coinflip/coinflips/history"
	).catch(() => null);
	return (
		<PageContainer className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Coinflips", path: "/arcade/coinflips" },
					{ name: "History", path: "/arcade/coinflips/history" },
				])}
			/>
			<PageHeader
				description="Every finished coinflip with its verifiable hash."
				title="Coinflip history"
			/>
			<CasinoSubNav links={COINFLIP_LINKS} />
			<CoinflipHistory initial={initial} />
		</PageContainer>
	);
}
