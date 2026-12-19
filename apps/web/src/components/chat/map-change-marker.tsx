"use client";

import type { ChatMapChange } from "@hype/contracts/chat";
import { Separator } from "@hype/ui/components/separator";
import { cn } from "@hype/ui/lib/utils";
import { MapIcon } from "lucide-react";

import { RelativeTime } from "@/components/site/relative-time";

import type { BubbleSize } from "./message-bubbles";

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

/** The map's picture as a small round chip, else a map icon. */
function MapThumb({
	thumbnail,
	compact,
}: {
	thumbnail: ChatMapChange["thumbnail"];
	compact: boolean;
}) {
	const box = compact ? "size-4" : "size-5";
	if (!thumbnail) {
		return <MapIcon aria-hidden="true" className="size-3.5 shrink-0" />;
	}
	const tint =
		thumbnail.tint && HEX_COLOUR.test(thumbnail.tint) ? thumbnail.tint : null;
	return (
		// biome-ignore lint/performance/noImgElement: map pictures come from media.titan.tf and staff-pasted hosts
		<img
			alt=""
			className={cn("shrink-0 rounded-full bg-muted object-cover", box)}
			decoding="async"
			height={20}
			loading="lazy"
			src={thumbnail.url}
			style={tint ? { backgroundColor: tint } : undefined}
			width={20}
		/>
	);
}

/**
 * Where a new map started on the channel's server: a thin rule with the map,
 * its mode and the time in a pill in the middle (separator with a label).
 */
export function MapChangeMarker({
	change,
	size = "default",
}: {
	change: ChatMapChange;
	size?: BubbleSize;
}) {
	const compact = size === "compact";
	return (
		<div className="flex items-center gap-1 sm:gap-2" data-slot="map-change">
			<Separator className="min-w-2 flex-1 sm:min-w-4" />
			<p
				className={cn(
					"flex min-w-0 max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full border bg-background text-muted-foreground sm:max-w-[85%]",
					compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
				)}
				title={change.mode ? `${change.map} · ${change.mode}` : change.map}
			>
				<MapThumb compact={compact} thumbnail={change.thumbnail} />
				<span className="sr-only">Map changed to</span>
				{/* On a narrow screen the mode gives up its room first, so the map name stays readable. */}
				<span className="max-w-[60%] shrink-0 truncate font-medium text-foreground">
					{change.map}
				</span>
				{change.mode ? (
					<>
						<span aria-hidden="true" className="shrink-0">
							·
						</span>
						<span className="min-w-0 truncate">{change.mode}</span>
					</>
				) : null}
				<span aria-hidden="true" className="shrink-0">
					·
				</span>
				<RelativeTime className="shrink-0" date={change.at} withTitle />
			</p>
			<Separator className="min-w-2 flex-1 sm:min-w-4" />
		</div>
	);
}
