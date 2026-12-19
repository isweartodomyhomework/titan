import type { Route } from "next";

import { IntentLink } from "@/components/site/intent-link";

import { Sparkline } from "../exchange/sparkline";

/** Lit segments of the meter: today's balance against the 30 day high. */
const SEGMENTS = 28;

export interface CardAction {
	href: Route;
	label: string;
}

export interface CardFigures {
	/** "$976.4K": the short figure (the site's number rule). */
	balance: string;
	/** "$976,402.10": the exact figure, in the title and for screen readers. */
	balanceFull: string;
	/** "+$1.2K", "−300" or "0". */
	change: string;
	changeSign: -1 | 0 | 1;
	days: number;
	high: string;
	/** Today's balance as a share of the high, 0 to 1. */
	ratio: number;
	series: number[];
}

/**
 * The face of a wallet card under its head strip: the balance with its 24
 * hour change, the meter, three stats and the card's links. White ink on the
 * card's colour; the links close a popover around the wallet (`onNavigate`).
 */
export function WalletCardBody({
	actions,
	figures,
	note,
	onNavigate,
}: {
	actions: readonly CardAction[];
	figures: CardFigures;
	note?: string;
	onNavigate?: () => void;
}) {
	const { change, changeSign, days, ratio } = figures;
	const lit = Math.round(Math.min(1, Math.max(0, ratio)) * SEGMENTS);
	const percent = Math.round(ratio * 100);
	const tone = { "-1": "down", "0": "flat", "1": "up" }[changeSign];
	return (
		<>
			<p className="pw-amount" title={figures.balanceFull}>
				<span aria-hidden="true">{figures.balance}</span>
				<span className="sr-only">{figures.balanceFull}</span>
			</p>
			{/* biome-ignore lint/a11y/useSemanticElements: <meter> cannot draw the card's segments */}
			<div
				aria-label={`Balance against the ${days} day high`}
				aria-valuemax={100}
				aria-valuemin={0}
				aria-valuenow={percent}
				aria-valuetext={`${percent}% of the ${days} day high`}
				className="pw-meter"
				role="meter"
			>
				{Array.from({ length: SEGMENTS }, (_, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed segments, the position is the identity
					<span data-on={i < lit ? "" : undefined} key={i} />
				))}
			</div>
			<dl className="pw-stats">
				<div>
					<dt>24h</dt>
					<dd data-tone={tone}>{change}</dd>
				</div>
				<div>
					<dt>{days}d high</dt>
					<dd>{figures.high}</dd>
				</div>
				<div>
					<dt>{days} days</dt>
					<dd className="pw-spark">
						{figures.series.length > 1 ? (
							<Sparkline
								className="h-full text-white [&_polygon]:fill-white/15"
								series={figures.series}
							/>
						) : (
							<span aria-hidden="true" className="pw-flat" />
						)}
					</dd>
				</div>
			</dl>
			<div className="pw-foot">
				{note ? <p className="pw-note">{note}</p> : <span />}
				<nav aria-label="Card links" className="pw-actions">
					{actions.map((action) => (
						<IntentLink
							className="pw-action"
							data-nodrag=""
							href={action.href}
							key={action.label}
							onClick={onNavigate}
						>
							{action.label}
						</IntentLink>
					))}
				</nav>
			</div>
		</>
	);
}
