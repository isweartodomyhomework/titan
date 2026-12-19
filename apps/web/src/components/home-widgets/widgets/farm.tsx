"use client";

import type { FarmState } from "@hype/contracts/farm";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";

import { formatClock } from "@/components/arcade/farm/farm-scene-hooks";
import { FARM_KEY } from "@/components/arcade/farm/use-farm";
import { countdown, useSecondsSince } from "@/hooks/use-countdown";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import {
	WidgetButton,
	WidgetCard,
	WidgetEmpty,
	WidgetLoading,
} from "../widget-card";

/**
 * The water line. A crop grows only when it is watered, so the honest timer
 * is the next drip for the tank (`nextDripInSeconds`, null when the tank is
 * full), not a growth clock.
 */
export function dripLine(drips: number, nextDrip: number | null): string {
	const tank = `${formatNumber(drips)} ${drips === 1 ? "drip" : "drips"}`;
	return nextDrip === null
		? `${tank}, tank full`
		: `${tank}, next in ${formatClock(nextDrip)}`;
}

function FarmBody({
	farm,
	fetching,
	updatedAt,
}: {
	farm: FarmState;
	fetching: boolean;
	updatedAt: number;
}) {
	const queryClient = useQueryClient();
	const elapsed = useSecondsSince(updatedAt);
	const nextDrip = countdown(farm.nextDripInSeconds, elapsed);
	// Like the farm page: when the drip timer runs out, ask the server again.
	useEffect(() => {
		if (nextDrip === 0 && !fetching) {
			queryClient.invalidateQueries({ exact: true, queryKey: FARM_KEY });
		}
	}, [nextDrip, fetching, queryClient]);
	const { crop } = farm;
	const open = <WidgetButton href="/arcade/farm">Open farm</WidgetButton>;
	if (!crop) {
		return (
			<div className="flex items-center justify-between gap-3">
				<WidgetEmpty>Nothing planted yet.</WidgetEmpty>
				{open}
			</div>
		);
	}
	const percent = Math.round(Math.min(1, Math.max(0, crop.progress)) * 100);
	return (
		<div className="space-y-2">
			<p className="flex items-baseline justify-between gap-2 text-sm">
				<span className="truncate font-semibold">{crop.name}</span>
				<span className="shrink-0 text-muted-foreground text-xs">
					{crop.stageName}
				</span>
			</p>
			<div
				aria-label={`${crop.name}: ${percent}% watered`}
				aria-valuemax={100}
				aria-valuemin={0}
				aria-valuenow={percent}
				className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
				role="progressbar"
			>
				<div
					className="h-full rounded-full bg-brand"
					style={{ width: `${percent}%` }}
				/>
			</div>
			<div className="flex items-center justify-between gap-3">
				<div className="min-w-0 text-xs tabular-nums">
					<p
						className={
							farm.canHarvest ? "font-semibold" : "text-muted-foreground"
						}
					>
						{farm.canHarvest
							? "Ready to harvest"
							: `Needs ${formatNumber(crop.need)} more water`}
					</p>
					<p className="truncate text-muted-foreground">
						{dripLine(farm.drips, nextDrip)}
						{farm.checkIn.done ? null : ". Daily check-in is open"}
					</p>
				</div>
				{open}
			</div>
		</div>
	);
}

/**
 * Farm: the player's crop from `GET /api/farm` (FarmState) under the farm
 * page's own `FARM_KEY`, so both share one cache (the page's hook needs the
 * server's first answer, so this widget runs its own query on the same key
 * and path). Signed in only.
 */
export function FarmWidget() {
	const me = useMe();
	const signedIn = Boolean(me.data);
	const farm = useQuery({
		enabled: signedIn,
		queryFn: () => api.get<FarmState>("/api/farm"),
		queryKey: FARM_KEY,
	});
	let body: ReactNode;
	if (me.isPending || (signedIn && farm.isPending)) {
		body = <WidgetLoading />;
	} else if (!signedIn) {
		body = (
			<WidgetEmpty>
				<Link
					className="font-semibold text-brand-text hover:underline"
					href="/login"
				>
					Sign in
				</Link>{" "}
				to grow a crop on your farm.
			</WidgetEmpty>
		);
	} else if (farm.data) {
		body = (
			<FarmBody
				farm={farm.data}
				fetching={farm.isFetching}
				updatedAt={farm.dataUpdatedAt}
			/>
		);
	} else {
		body = <WidgetEmpty>Your farm could not be loaded.</WidgetEmpty>;
	}
	return <WidgetCard title={HOME_WIDGET_TITLES.farm}>{body}</WidgetCard>;
}
