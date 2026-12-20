import type { Metadata } from "next";

import { OrdersView } from "@/components/commerce/orders-view";
import { PurchasesNav } from "@/components/commerce/purchases-nav";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { NOINDEX } from "@/lib/seo";

export const metadata: Metadata = { ...NOINDEX, title: "Gem orders" };

export default async function OrdersPage({
	searchParams,
}: {
	searchParams: Promise<{ q?: string }>;
}) {
	const { q = "" } = await searchParams;
	return (
		<RequireSignIn
			callbackURL="/orders"
			nav={<PurchasesNav />}
			title="Gem orders"
		>
			<OrdersView query={q} />
		</RequireSignIn>
	);
}
