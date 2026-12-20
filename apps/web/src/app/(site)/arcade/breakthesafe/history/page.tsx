import type { Metadata } from "next";
import { Suspense } from "react";

import { SafeHistory } from "@/components/casino/safe-history";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Every Break the Safe round on Titan: the pot, the PIN, how long it held, the attempts made and who opened it. Search by opener, SteamID or safe number.",
	path: "/arcade/breakthesafe/history",
	title: "Break the Safe history",
});

export default function BreakTheSafeHistoryPage() {
	// The history reads its search and filters from the URL.
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Break the Safe", path: "/arcade/breakthesafe" },
					{ name: "History", path: "/arcade/breakthesafe/history" },
				])}
			/>
			<Suspense>
				<SafeHistory />
			</Suspense>
		</>
	);
}
