"use client";

import {
	frontLegend,
	type Legend,
	type LegendsHunt,
	nextLegend,
} from "@hype/contracts/legends-hunt";
import { fullNumber } from "@hype/contracts/number-format";
import { useQuery } from "@tanstack/react-query";
import { SwordsIcon } from "lucide-react";
import { UPDATE_SLUG } from "@/components/legends/legends-data";
import { fightHealthPercent } from "@/components/legends/legends-fight";
import {
	LEGENDS_HUNT_PATH,
	legendsHuntFrom,
} from "@/components/legends/legends-hunt-gate";
import { api } from "@/lib/api-client";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";
import { livePoll } from "@/lib/query-policy";

import {
	WidgetCard,
	WidgetEmpty,
	WidgetLink,
	WidgetLoading,
	WidgetStatus,
	WidgetThumb,
} from "../widget-card";
import { useWidgetSeed } from "../widget-seed";

/** The fight moves slowly: a new read every half minute is plenty. */
const REFRESH_MS = 30_000;

const START = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	hour: "numeric",
	minute: "2-digit",
	month: "short",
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

/**
 * The boss fight (#861): the legend at the front of the hunt with its one
 * shared health pool, or the next one and when it wakes. The hunt's own
 * public read (GET /api/legends, through the gate that closes it while the
 * hunt is off), starting from the copy the page read on the server.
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
	const front = hunt ? frontLegend(hunt.legends) : null;
	const legend = front ?? (hunt ? nextLegend(hunt.legends) : null);
	const href = `/${UPDATE_SLUG}#legends`;
	if (!legend) {
		return (
			<WidgetCard title={HOME_WIDGET_TITLES.boss}>
				{isFetched ? (
					<WidgetEmpty icon={SwordsIcon}>
						No boss fight is on right now.
					</WidgetEmpty>
				) : (
					<WidgetLoading rows={1} />
				)}
			</WidgetCard>
		);
	}
	const health = Math.max(0, legend.health);
	const percent = fightHealthPercent(health, legend.maxHealth);
	const wakes = new Date(legend.wakesAt);
	return (
		<WidgetCard
			action={<WidgetLink href={href}>Fight</WidgetLink>}
			title={HOME_WIDGET_TITLES.boss}
		>
			<div className="flex items-center gap-3">
				<WidgetThumb icon={SwordsIcon} src={legendPicture(legend)} />
				<div className="min-w-0 flex-1">
					<p className="truncate font-semibold text-sm">{legend.name}</p>
					<p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground text-xs">
						<WidgetStatus tone={front ? "live" : "soon"}>
							{front ? "Awake" : "Up next"}
						</WidgetStatus>
						<span className="truncate">Legend {legend.numeral}</span>
					</p>
				</div>
			</div>
			{front ? (
				<>
					<div
						aria-label={`${legend.name}: health left`}
						aria-valuemax={legend.maxHealth}
						aria-valuemin={0}
						aria-valuenow={Math.min(health, legend.maxHealth)}
						aria-valuetext={`${percent}% health left`}
						className="mt-2 h-2.5 overflow-hidden rounded-full bg-foreground/10"
						role="progressbar"
					>
						<span
							className="block h-full rounded-full bg-destructive transition-[width] duration-500"
							style={{ width: `${percent}%` }}
						/>
					</div>
					<p className="mt-1 flex justify-between text-muted-foreground text-xs">
						<span>
							{fullNumber(health)} of {fullNumber(legend.maxHealth)}
						</span>
						<b className="text-foreground">{percent}%</b>
					</p>
				</>
			) : (
				<p className="mt-1 text-muted-foreground text-xs">
					Wakes {Number.isNaN(wakes.getTime()) ? "soon" : START.format(wakes)}
				</p>
			)}
		</WidgetCard>
	);
}
