"use client";

import type { FarmState } from "@hype/contracts/farm";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SproutIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect } from "react";

import {
	CropArt,
	type FarmStage,
} from "@/components/arcade/farm/farm-art-crops";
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
	WidgetStatus,
	WidgetThumb,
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
			<div className="flex items-center gap-3">
				<WidgetThumb icon={SproutIcon} />
				<div className="min-w-0 flex-1">
					<WidgetEmpty icon={SproutIcon}>Nothing planted yet.</WidgetEmpty>
				</div>
				{open}
			</div>
		);
	}
	const percent = Math.round(Math.min(1, Math.max(0, crop.progress)) * 100);
	return (
		<div className="space-y-2">
			<div className="flex items-center gap-3">
				<WidgetThumb>
					<CropArt
						className="h-9 w-auto"
						id={crop.id}
						stage={Math.min(3, Math.max(0, crop.stage)) as FarmStage}
					/>
				</WidgetThumb>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-semibold text-sm">
						{crop.name}
					</span>
					<span className="mt-0.5 flex items-center gap-1.5 text-muted-foreground text-xs">
						{farm.canHarvest ? (
							<WidgetStatus tone="ready">Ready</WidgetStatus>
						) : null}
						{crop.stageName}
					</span>
				</span>
			</div>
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
			<WidgetEmpty icon={SproutIcon}>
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
		body = (
			<WidgetEmpty icon={SproutIcon}>
				Your farm could not be loaded.
			</WidgetEmpty>
		);
	}
	return <WidgetCard title={HOME_WIDGET_TITLES.farm}>{body}</WidgetCard>;
}
