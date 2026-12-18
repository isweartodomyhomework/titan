"use client";

import type { SupplyOffer, SupplyPage } from "@hype/contracts/supply";

import type { DailySplit, DailyShelf as Picks } from "./daily-split";
import { OfferGrid } from "./offer-grid";
import { SectionTitle } from "./section-title";
import { TimeLeft } from "./time-left";

/** "New items in 5 h 12 min", on the server's clock. */
function NextRotation({
	nextAt,
	serverNow,
	onRotate,
}: {
	nextAt: string;
	serverNow: string;
	onRotate: () => void;
}) {
	return (
		<p className="text-sm">
			New items in{" "}
			<TimeLeft
				className="font-semibold"
				doneLabel="a moment"
				// A new rotation is a new countdown (it fires once).
				key={nextAt}
				onDone={onRotate}
				serverNow={serverNow}
				to={nextAt}
			/>
		</p>
	);
}

function DailyShelf({
	id,
	title,
	lead,
	picks,
	page,
	compact,
	priority,
	onOrder,
	onExpire,
}: {
	id: string;
	title: string;
	lead: string;
	picks: Picks;
	page: SupplyPage;
	compact: boolean;
	priority: boolean;
	onOrder: (offer: SupplyOffer) => void;
	onExpire: () => void;
}) {
	return (
		<section aria-labelledby={id} className="space-y-4">
			<SectionTitle
				id={id}
				lead={lead}
				meta={
					page.rotation ? (
						<NextRotation
							nextAt={page.rotation.nextAt}
							onRotate={onExpire}
							serverNow={page.now}
						/>
					) : null
				}
				title={title}
			/>
			{picks.current.length > 0 ? (
				<OfferGrid
					compact={compact}
					offers={picks.current}
					onExpire={onExpire}
					onOrder={onOrder}
					priority={priority}
					serverNow={page.now}
				/>
			) : null}
			{picks.ended.length > 0 ? (
				<div className="space-y-2">
					<h3 className="font-semibold text-muted-foreground text-sm">Ended</h3>
					<OfferGrid
						compact
						offers={picks.ended}
						onExpire={onExpire}
						onOrder={onOrder}
						serverNow={page.now}
					/>
				</div>
			) : null}
		</section>
	);
}

/**
 * The two shelves of the daily rotation, above the rest of the store: the
 * daily drop (rare items the shop never sells) and the daily deals (shop
 * items at a discount). A shelf that is off or has no picks is left out.
 * When the countdown runs out, `onExpire` asks the server for the new picks.
 */
export function DailyShelves({
	split,
	page,
	onOrder,
	onExpire,
}: {
	split: DailySplit;
	page: SupplyPage;
	onOrder: (offer: SupplyOffer) => void;
	onExpire: () => void;
}) {
	return (
		<>
			{split.drop ? (
				<DailyShelf
					compact={false}
					id="supply-daily-drop"
					lead="Rare items the shop never sells. A new set every day, while stock lasts."
					onExpire={onExpire}
					onOrder={onOrder}
					page={page}
					picks={split.drop}
					priority
					title="Daily drop"
				/>
			) : null}
			{split.deals ? (
				<DailyShelf
					compact
					id="supply-daily-deals"
					lead="Shop items at a discount. A new set every day, while stock lasts."
					onExpire={onExpire}
					onOrder={onOrder}
					page={page}
					picks={split.deals}
					priority={!split.drop}
					title="Daily deals"
				/>
			) : null}
		</>
	);
}
