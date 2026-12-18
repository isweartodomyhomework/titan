"use client";

import type { SupplyOffer, SupplyPage } from "@hype/contracts/supply";
import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { docsUrl } from "@/components/core/docs-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";

import { BuyDialog } from "./buy-dialog";
import { DailyShelves } from "./daily-shelves";
import { splitDaily } from "./daily-split";
import { useSupplyPage } from "./hooks";
import { MyOrders } from "./my-orders";
import { OfferGrid } from "./offer-grid";
import { SectionTitle } from "./section-title";
import { ExpPacksShelf, GiftsShelf, Shelf } from "./standing-shelves";
import { ORDERS, WaitingStrip } from "./waiting-strip";

const DOCS = docsUrl("economy/supply-store") as Route;

/** Limited by stock or by time, or only sold here: the Exclusives shelf. */
const isExclusive = (offer: SupplyOffer) =>
	offer.exclusive || offer.stock !== null || offer.endsAt !== null;

function Intro() {
	return (
		<>
			Limited goods sold by Titan itself. You pay when you order, and the crate
			arrives in your inventory at its delivery time.{" "}
			<Link
				className="font-medium text-brand-text underline-offset-2 hover:underline"
				href={DOCS}
			>
				How the Supply Store works
			</Link>
		</>
	);
}

/** The shelves under the daily ones: exclusives, then always in stock. */
function Shelves({
	page,
	rest,
	daily,
	onOrder,
	onExpire,
}: {
	page: SupplyPage;
	rest: SupplyOffer[];
	/** A daily shelf is shown above: no "nothing here" note for exclusives. */
	daily: boolean;
	onOrder: (offer: SupplyOffer) => void;
	onExpire: () => void;
}) {
	const exclusives = rest.filter(isExclusive);
	const standing = rest.filter((o) => !isExclusive(o));
	return (
		<>
			{exclusives.length > 0 || !daily ? (
				<section aria-labelledby="supply-exclusives" className="space-y-4">
					<SectionTitle
						id="supply-exclusives"
						lead="Limited by stock or by time. Sold out and ended drops stay here for a day."
						title="Exclusives"
					/>
					{exclusives.length > 0 ? (
						<OfferGrid
							offers={exclusives}
							onExpire={onExpire}
							onOrder={onOrder}
							priority={!daily}
							serverNow={page.now}
						/>
					) : (
						<p className="rounded-xl bg-card p-4 text-muted-foreground text-sm">
							No exclusive drops right now. The next one shows up here a week
							before it opens.
						</p>
					)}
				</section>
			) : null}

			<section aria-labelledby="supply-standing" className="space-y-6">
				<SectionTitle
					id="supply-standing"
					lead="No stock count and no end date."
					title="Always in stock"
				/>
				{standing.length > 0 ? (
					<Shelf
						description="Standing orders from the Titan depot."
						title="Supply goods"
					>
						<OfferGrid
							compact
							offers={standing}
							onExpire={onExpire}
							onOrder={onOrder}
							serverNow={page.now}
						/>
					</Shelf>
				) : null}
				<ExpPacksShelf />
				<GiftsShelf />
			</section>
		</>
	);
}

/** /supply: Titan's own store of limited goods that arrive by delivery. */
export function SupplyView({ initial }: { initial?: SupplyPage }) {
	const { data: page, error, refetch } = useSupplyPage(initial);
	// From the server's answer, so the first render matches on both sides.
	const signedIn = Boolean(page?.waiting);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const reload = () => {
		refetch();
	};
	const split = page ? splitDaily(page) : null;
	// Always the offer as the server last described it (price, stock, state).
	const selected = page?.offers.find((o) => o.id === selectedId) ?? null;
	const order = (offer: SupplyOffer) => setSelectedId(offer.id);
	return (
		<PageContainer className="space-y-10">
			<div className="space-y-4">
				<PageHeader
					actions={
						signedIn ? (
							<Button
								nativeButton={false}
								render={<Link href={ORDERS} />}
								variant="outline"
							>
								My orders
							</Button>
						) : null
					}
					className="pb-0"
					description={<Intro />}
					title="Supply Store"
				/>
				{page ? (
					<WaitingStrip onArrive={reload} page={page} signedIn={signedIn} />
				) : null}
			</div>

			{error && !page ? (
				<QueryError
					error={error}
					onRetry={reload}
					title="Couldn't load the Supply Store"
				/>
			) : null}
			{page || error ? null : (
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
					<Skeleton className="h-96 rounded-xl" />
					<Skeleton className="h-96 rounded-xl" />
					<Skeleton className="hidden h-96 rounded-xl lg:block" />
				</div>
			)}

			{page && split ? (
				<>
					<DailyShelves
						onExpire={reload}
						onOrder={order}
						page={page}
						split={split}
					/>
					<Shelves
						daily={Boolean(split.drop || split.deals)}
						onExpire={reload}
						onOrder={order}
						page={page}
						rest={split.rest}
					/>

					{signedIn ? (
						<section aria-labelledby="supply-orders" className="space-y-4">
							<SectionTitle
								id="supply-orders"
								lead="What you ordered here. A waiting order can be cancelled for a full refund until it arrives."
								title="My orders"
							/>
							<MyOrders
								empty={
									<p className="rounded-xl bg-card p-4 text-muted-foreground text-sm">
										You have not ordered anything yet. Pick a crate above and it
										is tracked here until it arrives.
									</p>
								}
								preview
							/>
						</section>
					) : null}
					<BuyDialog
						offer={selected}
						onClose={() => setSelectedId(null)}
						serverNow={page.now}
					/>
				</>
			) : null}
		</PageContainer>
	);
}
