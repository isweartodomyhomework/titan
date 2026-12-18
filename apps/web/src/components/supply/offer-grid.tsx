"use client";

import type { SupplyOffer } from "@hype/contracts/supply";

import { OfferCard } from "./offer-card";

/** A grid of offer cards: large, or `compact` (four to a row on desktop). */
export function OfferGrid({
	offers,
	serverNow,
	compact = false,
	priority = false,
	onOrder,
	onExpire,
}: {
	offers: SupplyOffer[];
	/** `now` of the response that carried the offers. */
	serverNow: string;
	compact?: boolean;
	/** The grid is the first thing on the page: load its first row eagerly. */
	priority?: boolean;
	onOrder: (offer: SupplyOffer) => void;
	onExpire: () => void;
}) {
	return (
		<div
			className={
				compact
					? "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
					: "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
			}
		>
			{offers.map((offer, index) => (
				<OfferCard
					compact={compact}
					key={offer.id}
					offer={offer}
					onExpire={onExpire}
					onOrder={onOrder}
					priority={priority && index < (compact ? 4 : 3)}
					serverNow={serverNow}
				/>
			))}
		</div>
	);
}
