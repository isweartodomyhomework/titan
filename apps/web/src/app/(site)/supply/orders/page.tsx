import type { Metadata } from "next";

import { PurchasesNav } from "@/components/commerce/purchases-nav";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { SupplyOrdersView } from "@/components/supply/supply-orders-view";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { ...NOINDEX, title: "Supply orders" };

export default function SupplyOrdersPage() {
	return (
		<RequireSignIn
			callbackURL="/supply/orders"
			nav={<PurchasesNav />}
			title="Supply orders"
		>
			<SupplyOrdersView />
		</RequireSignIn>
	);
}
