"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useState } from "react";

import { useUrlFilters } from "@/components/admin/kit/use-url-filters";

import { OffersTable } from "./offers-table";
import { type OrdersOfferFilter, OrdersQueue } from "./orders-queue";
import { RotationTab } from "./rotation/rotation-tab";
import { ORDER_DEFAULTS } from "./supply-list-filters";

const TABS = ["offers", "orders", "rotation"] as const;
type Tab = (typeof TABS)[number];
/** The tab, and the queue status that "Buyers" resets. Module constant. */
const TAB_DEFAULTS = { status: ORDER_DEFAULTS.status, tab: "offers" };

const tabOf = (value: string): Tab =>
	(TABS as readonly string[]).includes(value) ? (value as Tab) : "offers";

/**
 * /admin/supply: the offers Titan sells, the orders players placed and the
 * daily rotation. "Buyers" on an offer opens the order queue on that offer,
 * every status. The tab is kept in the address bar.
 */
export function SupplyAdmin({ isRoot }: { isRoot: boolean }) {
	const [{ tab }, set] = useUrlFilters(TAB_DEFAULTS);
	const [buyersOf, setBuyersOf] = useState<OrdersOfferFilter | null>(null);
	const showBuyers = (offer: OrdersOfferFilter) => {
		setBuyersOf({ id: offer.id, title: offer.title });
		set({ status: "all", tab: "orders" });
	};
	return (
		<Tabs
			onValueChange={(value) => set({ tab: String(value) })}
			value={tabOf(tab)}
		>
			<TabsList>
				<TabsTrigger value="offers">Offers</TabsTrigger>
				<TabsTrigger value="orders">Order queue</TabsTrigger>
				<TabsTrigger value="rotation">Daily rotation</TabsTrigger>
			</TabsList>
			<TabsContent className="pt-4" value="offers">
				<OffersTable isRoot={isRoot} onBuyers={showBuyers} />
			</TabsContent>
			<TabsContent className="pt-4" value="orders">
				<OrdersQueue
					key={buyersOf?.id ?? "all"}
					offer={buyersOf}
					onClearOffer={() => setBuyersOf(null)}
				/>
			</TabsContent>
			<TabsContent className="pt-4" value="rotation">
				<RotationTab onBuyers={showBuyers} />
			</TabsContent>
		</Tabs>
	);
}
