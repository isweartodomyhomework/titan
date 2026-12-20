"use client";

import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";

import { LegendHealthBar } from "@/components/legends/legend-health-bar";
import { UPDATE_SLUG } from "@/components/legends/legends-data";
import { fightHeals, healTick } from "@/components/legends/legends-fight-heal";
import {
	LEGENDS_HUNT_PATH,
	legendsHuntFrom,
} from "@/components/legends/legends-hunt-gate";
import { LegendsRotation } from "@/components/legends/legends-rotation";
import {
	type StageState,
	stageLegend,
} from "@/components/legends/legends-stage";
import { api } from "@/lib/api-client";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";
import { livePoll } from "@/lib/query-policy";
import { zonedFormat } from "@/lib/zone";

import { WidgetCard, WidgetLoading, WidgetStatus } from "../widget-card";
import { useWidgetSeed } from "../widget-seed";

/** The fight moves slowly: a new read every half minute is plenty. */
const REFRESH_MS = 30_000;

/** "Sat 20 Dec, 8:00 PM", in the player's own zone. */
const START = zonedFormat(undefined, {
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
	month: "short",
	weekday: "short",
});

/** The legend's own art, else its class portrait (public/art/classes). */
export function legendPicture(
	legend: Pick<Legend, "art" | "className">
): string | null {
	if (legend.art) {
		return legend.art;
	}
	return legend.className ? `/art/classes/${legend.className}-red.webp` : null;
}

/** "Target · Last stand", "Defeated" or "Up next", on a dark pill over the art. */
function LegendChip({ legend, state }: { legend: Legend; state: StageState }) {
	const awake = state === "target";
	const phase = awake ? legend.fight?.phaseLabel : null;
	return (
		<span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-white">
			{awake ? (
				<WidgetStatus tone="live">Target</WidgetStatus>
			) : (
				<span className="inline-flex h-4 items-center rounded-full bg-white/15 px-1.5 font-semibold text-[10px] uppercase leading-none tracking-wider">
					{state === "defeated" ? "Defeated" : "Up next"}
				</span>
			)}
			{phase ? (
				<span className="font-semibold text-xs leading-none">{phase}</span>
			) : null}
		</span>
	);
}

/**
 * The legend's picture as the card's header band, the chip over its bottom
 * left. Taller in the phone feed; grey while the legend sleeps.
 */
function LegendBand({ legend, state }: { legend: Legend; state: StageState }) {
	const awake = state === "target";
	const src = legendPicture(legend);
	const chip = <LegendChip legend={legend} state={state} />;
	if (!src) {
		return <div>{chip}</div>;
	}
	return (
		<div className="relative">
			{/* biome-ignore lint/performance/noImgElement: art from the API, any host */}
			<img
				alt=""
				className={cn(
					"h-36 w-full rounded-2xl bg-foreground/[0.06] object-cover object-[50%_20%] md:h-28",
					!awake && "opacity-70 grayscale"
				)}
				decoding="async"
				height={224}
				src={src}
				width={640}
			/>
			<span className="absolute bottom-2 left-2">{chip}</span>
		</div>
	);
}

/**
 * The boss fight (#861): the target of the rotation's turn (#871) with its
 * one shared health pool, live, the countdown to the next turn and today's
 * order, and a Fight now button; or, while none is awake, the next one and
 * when it wakes. Nothing at all when neither is known. The
 * hunt's own public read (GET /api/legends, through the gate that closes it
 * while the hunt is off), starting from the copy the page read on the server.
 */
export function BossWidget() {
	const seed = useWidgetSeed();
	const { data, isFetched } = useQuery({
		initialData: seed.hunt ?? undefined,
		queryFn: () => legendsHuntFrom((path) => api.get(path)),
		queryKey: ["legends", "hunt", LEGENDS_HUNT_PATH],
		refetchInterval: livePoll(REFRESH_MS),
		refetchIntervalInBackground: false,
	});
	const hunt: LegendsHunt | null = data ?? null;
	const pick = hunt ? stageLegend(hunt.legends, new Date()) : null;
	if (!(hunt && pick)) {
		return isFetched ? null : (
			<WidgetCard title={HOME_WIDGET_TITLES.boss}>
				<WidgetLoading rows={2} />
			</WidgetCard>
		);
	}
	const { legend, state } = pick;
	const awake = state === "target";
	// The newest heal as a green tick-up on the bar while it is fresh (#1002).
	const heal = awake
		? healTick(
				fightHeals(legend.fight),
				legend.health,
				legend.maxHealth,
				Date.now()
			)
		: null;
	const wakesAt = new Date(legend.wakesAt);
	// Only a real date: no "soon" stand-in.
	const wakes =
		state !== "next" || Number.isNaN(wakesAt.getTime()) ? null : wakesAt;
	return (
		<WidgetCard title={HOME_WIDGET_TITLES.boss}>
			<LegendBand legend={legend} state={state} />
			<div className="mt-3 flex items-baseline justify-between gap-3">
				<p className="min-w-0 truncate font-display font-extrabold text-lg uppercase leading-none">
					{legend.name}
				</p>
				<span className="shrink-0 text-muted-foreground text-xs">
					Legend {legend.numeral}
				</span>
			</div>
			{awake ? (
				<LegendHealthBar
					className="mt-2"
					heal={heal}
					health={legend.health}
					maxHealth={legend.maxHealth}
					name={legend.name}
				/>
			) : null}
			{state === "next" ? null : (
				<LegendsRotation className="mt-2" compact legends={hunt.legends} />
			)}
			{wakes ? (
				<p className="mt-1.5 text-muted-foreground text-xs">
					Wakes{" "}
					<time dateTime={wakes.toISOString()}>{START.format(wakes)}</time>
				</p>
			) : null}
			<Link
				className="mt-3 flex h-9 w-full items-center justify-center rounded-full bg-brand font-semibold text-brand-foreground text-sm outline-none transition-colors hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring"
				href={`/${UPDATE_SLUG}#legends` as Route}
			>
				{state === "next" ? "See the legends" : "Fight now"}
			</Link>
		</WidgetCard>
	);
}
