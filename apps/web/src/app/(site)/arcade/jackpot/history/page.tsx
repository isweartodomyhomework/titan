import type { Metadata } from "next";
import { CasinoSubNav } from "@/components/casino/casino-nav";
import { JackpotHistory } from "@/components/coinflip/jackpot-history";
import { JACKPOT_LINKS } from "@/components/coinflip/nav";
import type { CursorPage, JackpotRound } from "@/components/coinflip/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every finished Super Jackpot round on Titan: the winner and their chance, each player's deposits and the round hash that links to its fairness check.",
	path: "/arcade/jackpot/history",
	title: "Super Jackpot history",
});

export default async function JackpotHistoryPage() {
	const initial = await apiGetOrNull<CursorPage<JackpotRound>>(
		"/api/coinflip/jackpot/history"
	).catch(() => null);
	return (
		<PageContainer className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Super Jackpot", path: "/arcade/jackpot" },
					{ name: "History", path: "/arcade/jackpot/history" },
				])}
			/>
			<PageHeader
				description="Every finished Super Jackpot round, its winner and all deposits."
				title="Super Jackpot history"
			/>
			<CasinoSubNav links={JACKPOT_LINKS} />
			<JackpotHistory initial={initial} />
		</PageContainer>
	);
}
