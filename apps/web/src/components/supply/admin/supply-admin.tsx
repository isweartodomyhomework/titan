"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useState } from "react";

import { OffersTable } from "./offers-table";
import { type OrdersOfferFilter, OrdersQueue } from "./orders-queue";
import { RotationTab } from "./rotation/rotation-tab";

type Tab = "offers" | "orders" | "rotation";

/**
 * /admin/supply: the offers Titan sells, the orders players placed and the
 * daily rotation. "Buyers" on an offer opens the order queue on that offer.
 */
export function SupplyAdmin({ isRoot }: { isRoot: boolean }) {
	const [tab, setTab] = useState<Tab>("offers");
	const [buyersOf, setBuyersOf] = useState<OrdersOfferFilter | null>(null);
	const showBuyers = (offer: OrdersOfferFilter) => {
		setBuyersOf({ id: offer.id, title: offer.title });
		setTab("orders");
	};
	return (
		<Tabs onValueChange={(value) => setTab(value as Tab)} value={tab}>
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
