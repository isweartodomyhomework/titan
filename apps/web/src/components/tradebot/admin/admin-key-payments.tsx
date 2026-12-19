"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";

import { useUrlFilters } from "@/components/admin/kit/use-url-filters";

import { OrdersTab } from "./orders-tab";
import { PaymentsTab } from "./payments-tab";

// The open tab lives in the address bar with its filters (module constant:
// useUrlFilters wants a stable object).
const TAB_DEFAULTS = { tab: "orders" };

/** /admin/commerce/key-payments: key payment orders + received-keys ledger. */
export function AdminKeyPayments() {
	const [{ tab }, set] = useUrlFilters(TAB_DEFAULTS);
	return (
		<Tabs
			onValueChange={(next) => set({ tab: String(next) })}
			value={tab === "payments" ? "payments" : "orders"}
		>
			<TabsList>
				<TabsTrigger value="orders">Orders</TabsTrigger>
				<TabsTrigger value="payments">Payments</TabsTrigger>
			</TabsList>
			<TabsContent className="pt-3" value="orders">
				<OrdersTab />
			</TabsContent>
			<TabsContent className="pt-3" value="payments">
				<PaymentsTab />
			</TabsContent>
		</Tabs>
	);
}
