"use client";

import { applyHubView } from "@hype/contracts/contracts-hub-filter";
import {
	DEFAULT_VIEW,
	isDefaultView,
	viewToQuery,
} from "@hype/contracts/contracts-hub-view";
import { Button } from "@hype/ui/components/button";
import type { ReactNode } from "react";
import { PageContainer } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { countLabel } from "@/lib/format";

import { ContractCard } from "./contract-card";
import { ContractsHeader } from "./contracts-header";
import { FestiveProgress } from "./festive-progress";
import { useHubClock } from "./hub-clock";
import { HubFilters } from "./hub-filters";
import {
	displayState,
	fractionDone,
	ms,
	openCount,
	sortContracts,
} from "./hub-model";
import {
	FilterEmpty,
	HubEmpty,
	HubSkeleton,
	QuestSlots,
	RestockTile,
	ZoneHeading,
} from "./hub-states";
import { HubSummary } from "./hub-summary";
import { viewOf } from "./hub-url";
import { heldContract } from "./take-words";
import type {
	ContractsHub,
	HubActions,
	HubContract,
	HubView,
	HubViewResult,
} from "./types";

interface BoardProps {
	actions: HubActions;
	hub: ContractsHub;
	nowMs: number;
	onViewChange: (next: HubView) => void;
	view: HubView;
}

/**
 * The filtered, sorted list and chip counts for a view. The server's answer
 * is used while it is for this view and knows every card; after a pick it
 * is worked out here until the fresh answer lands, so chips never wait.
 */
export function viewResult(
	hub: ContractsHub,
	view: HubView,
	nowMs: number
): Omit<HubViewResult, "filter"> {
	const known = new Set(hub.contracts.map((c) => c.id));
	if (
		hub.view &&
		viewToQuery(hub.view.filter) === viewToQuery(view) &&
		hub.view.total === hub.contracts.length &&
		hub.view.ids.every((id) => known.has(id))
	) {
		return hub.view;
	}
	return applyHubView(hub.contracts, view, nowMs);
}

function inOrder(hub: ContractsHub, ids: readonly string[]): HubContract[] {
	const byId = new Map(hub.contracts.map((c) => [c.id, c]));
	return ids.flatMap((id) => {
		const c = byId.get(id);
		return c ? [c] : [];
	});
}

function Cards({
	list,
	hub,
	nowMs,
	actions,
	className,
	tail,
}: Pick<BoardProps, "actions" | "hub" | "nowMs"> & {
	list: HubContract[];
	className: string;
	/** A last tile after the cards (the next restock). */
	tail?: ReactNode;
}) {
	const holding = heldContract(hub.contracts);
	return (
		<ul className={className}>
			{list.map((contract) => (
				<li className="flex [&>article]:w-full" key={contract.id}>
					<ContractCard
						actions={actions}
						contract={contract}
						holding={holding}
						nowMs={nowMs}
						viewer={hub.viewer}
					/>
				</li>
			))}
			{tail}
		</ul>
	);
}

/**
 * Everything active at once: contracts (jobs, side, class) as a board on
 * the left, the quest slots as a column on the right. On a phone the two
 * stack and the kind chips narrow the page.
 */
function TwoZones({
	hub,
	nowMs,
	actions,
	onViewChange,
	visible,
}: BoardProps & {
	visible: HubContract[];
}) {
	const contracts = visible.filter(
		(c) => c.kind !== "quest" && c.kind !== "challenge"
	);
	const quests = visible.filter((c) => c.kind === "quest");
	const held = openCount(hub.contracts, "quest", nowMs);
	// Packs under way, ready to claim or with an end date (events) show here;
	// the other live packs wait under the Challenges filter.
	const allPacks = visible.filter((c) => c.kind === "challenge");
	const packs = allPacks.filter((c) => {
		const state = displayState(c, nowMs);
		return (
			state !== "locked" &&
			(state !== "active" || c.deadline !== null || fractionDone(c) > 0)
		);
	});
	const morePacks = allPacks.length - packs.length;
	return (
		<div className="space-y-8">
			<div className="grid gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
				<section aria-labelledby="zone-contracts">
					<ZoneHeading
						id="zone-contracts"
						note={`Side contracts today: ${hub.side.today} of ${hub.side.perDay}`}
						title="On the clock"
					/>
					<Cards
						actions={actions}
						className="grid gap-4 md:grid-cols-2"
						hub={hub}
						list={contracts}
						nowMs={nowMs}
						tail={
							<RestockTile
								nowMs={nowMs}
								restockMs={ms(hub.jobs.nextRestockAt) ?? nowMs}
							/>
						}
					/>
				</section>
				<section aria-labelledby="zone-quests">
					<ZoneHeading
						id="zone-quests"
						note={`No time limit. ${held} of ${hub.quests.max} slots`}
						title="Quests"
					/>
					<div className="space-y-4">
						<Cards
							actions={actions}
							className="grid gap-4 md:grid-cols-2 lg:grid-cols-1"
							hub={hub}
							list={quests}
							nowMs={nowMs}
						/>
						<QuestSlots
							free={hub.quests.max - held}
							nextDropMs={ms(hub.quests.nextDropAt)}
							nowMs={nowMs}
						/>
					</div>
				</section>
			</div>
			{packs.length > 0 || morePacks > 0 ? (
				<section aria-labelledby="zone-packs">
					<ZoneHeading
						id="zone-packs"
						note="Each challenge pays when you finish it, the pack bonus when the pack is done"
						title="Challenge packs"
					/>
					<div className="space-y-4">
						<Cards
							actions={actions}
							className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
							hub={hub}
							list={packs}
							nowMs={nowMs}
						/>
						{morePacks > 0 ? (
							<Button
								onClick={() => onViewChange(viewOf({ kind: ["challenge"] }))}
								variant="outline"
							>
								{packs.length > 0
									? `See ${countLabel(morePacks, "more pack")}`
									: `See ${countLabel(morePacks, "challenge pack")}`}
							</Button>
						) : null}
					</div>
				</section>
			) : null}
		</div>
	);
}

function Board(props: BoardProps & { visible: HubContract[] }) {
	const { hub, nowMs, view, actions, onViewChange, visible } = props;
	if (hub.contracts.length === 0) {
		return <HubEmpty hub={hub} nowMs={nowMs} />;
	}
	if (isDefaultView(view)) {
		return <TwoZones {...props} />;
	}
	const onlyQuests =
		view.kind.length === 1 &&
		view.kind[0] === "quest" &&
		isDefaultView({ ...view, kind: [] });
	const questSlots = onlyQuests
		? Math.max(0, hub.quests.max - openCount(hub.contracts, "quest", nowMs))
		: 0;
	if (visible.length === 0 && questSlots === 0) {
		return (
			<FilterEmpty
				hub={hub}
				onReset={() => onViewChange({ ...DEFAULT_VIEW, sort: view.sort })}
				view={view}
			/>
		);
	}
	return (
		<div className="space-y-4">
			<Cards
				actions={actions}
				className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
				hub={hub}
				list={visible}
				nowMs={nowMs}
			/>
			<QuestSlots
				free={questSlots}
				nextDropMs={ms(hub.quests.nextDropAt)}
				nowMs={nowMs}
			/>
		</div>
	);
}

/**
 * The contracts hub: jobs, side contracts, class contracts and quests on
 * one page. It only draws what it is given; a container fetches the hub,
 * keeps the view (in the URL and per user) and wires the actions.
 */
export function ContractsHubView({
	banner,
	hub,
	view,
	onViewChange,
	actions,
	loading = false,
}: {
	/** A strip under the header (the legend hunt while it is on). */
	banner?: ReactNode;
	hub: ContractsHub;
	view: HubView;
	onViewChange: (next: HubView) => void;
	actions: HubActions;
	loading?: boolean;
}) {
	const nowMs = useHubClock(ms(hub.now) ?? 0);
	let body: ReactNode;
	if (loading) {
		body = <HubSkeleton />;
	} else if (hub.viewer) {
		const result = viewResult(hub, view, nowMs);
		const visible = inOrder(hub, result.ids);
		body = (
			<div className="flex flex-col gap-5">
				<HubSummary actions={actions} hub={hub} nowMs={nowMs} />
				<FestiveProgress contracts={hub.contracts} nowMs={nowMs} />
				{hub.contracts.length > 0 ? (
					<HubFilters
						facets={result.facets}
						hub={hub}
						onChange={onViewChange}
						shown={visible.length}
						view={view}
					/>
				) : null}
				<Board
					actions={actions}
					hub={hub}
					nowMs={nowMs}
					onViewChange={onViewChange}
					view={view}
					visible={visible}
				/>
			</div>
		);
	} else {
		body = (
			<div className="space-y-8">
				<SignInRequired
					callbackURL="/contracts"
					description="Your jobs, side contracts and quests are tracked while you play. Sign in to take contracts, see your progress and claim rewards here."
					title="Sign in to see your contracts"
				/>
				{hub.contracts.length > 0 ? (
					<section aria-labelledby="zone-board">
						<ZoneHeading
							id="zone-board"
							note="Take one here once you sign in, or on a Titan server"
							title="On the job board today"
						/>
						<Cards
							actions={actions}
							className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
							hub={hub}
							list={sortContracts(hub.contracts, nowMs)}
							nowMs={nowMs}
						/>
					</section>
				) : null}
			</div>
		);
	}

	return (
		<PageContainer>
			<ContractsHeader view="hub" />
			{banner}
			{body}
		</PageContainer>
	);
}
