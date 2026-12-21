import type { SupplyPage } from "@hype/contracts/supply";
import type { Metadata } from "next";

import { SupplyMerchant } from "@/components/merchants/merchants";
import { SupplyView } from "@/components/supply/supply-view";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Limited goods sold by Titan itself: a daily drop of rare items the shop never sells, daily deals on shop items, and crates that arrive at their delivery time.",
	path: "/supply",
	title: "Supply Store",
});

export default async function SupplyStorePage() {
	const initial = await apiGetOrNull<SupplyPage>("/api/commerce/supply").catch(
		() => null
	);
	return (
		<>
			<SupplyMerchant />
			<SupplyView initial={initial ?? undefined} />
		</>
	);
}
