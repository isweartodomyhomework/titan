import type { Metadata } from "next";
import { Suspense } from "react";

import { LotteryHistory } from "@/components/casino/lottery-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Past draws of the weekly Titan lottery: the pot, tickets sold, the winner and the winning ticket of each one. Search by winner, SteamID or lottery number.",
	path: "/arcade/lottery/history",
	title: "Lottery history",
});

export default function LotteryHistoryPage() {
	// The history reads its search and filters from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Lottery", path: "/arcade/lottery" },
					{ name: "History", path: "/arcade/lottery/history" },
				])}
			/>
			<Suspense>
				<LotteryHistory />
			</Suspense>
		</>
	);
}
