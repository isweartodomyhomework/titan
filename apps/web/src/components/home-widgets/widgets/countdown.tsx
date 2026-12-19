"use client";

import type {
	MySeasonResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import { useQuery } from "@tanstack/react-query";
import { HourglassIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Num } from "@/components/core/num";
import { useTimeLeft } from "@/components/seasons/season-hero";
import { SEASONS_HREF } from "@/components/seasons/season-rail-card";
import { seasonTheme } from "@/components/seasons/season-theme";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import {
	WidgetCard,
	WidgetEmpty,
	WidgetLink,
	WidgetLoading,
	WidgetStatus,
	WidgetThumb,
} from "../widget-card";

const SEASONS_PATH = "/api/progression/seasons";
/** The public season reads are cached for a minute on the server. */
const STALE_MS = 60_000;

/** The viewer's place in the season, or a line why there is none. */
function MyRank({ number, signedIn }: { number: number; signedIn: boolean }) {
	const mine = useQuery({
		enabled: signedIn,
		queryFn: () =>
			api.get<MySeasonResponse>(`${SEASONS_PATH}/me?season=${number}`),
		queryKey: ["seasons", number, "me"],
		retry: false,
		staleTime: STALE_MS,
	});
	if (!signedIn) {
		return (
			<p className="text-muted-foreground text-xs">
				<Link
					className="font-semibold text-brand-text hover:underline"
					href="/login"
				>
					Sign in
				</Link>{" "}
				to see your rank.
			</p>
		);
	}
	if (mine.isPending) {
		return <WidgetLoading rows={1} />;
	}
	const standing = mine.data?.standing ?? null;
	if (!standing) {
		return (
			<p className="text-muted-foreground text-xs">
				{mine.isError
					? "Could not load your rank."
					: "You have no season XP yet."}
			</p>
		);
	}
	return (
		<p className="text-sm">
			Your rank{" "}
			<b className="font-semibold tabular-nums">
				#<Num value={standing.rank} />
			</b>
		</p>
	);
}

/**
 * Season countdown: the time left in the running season, its name and your
 * rank in it. Reads GET /api/progression/seasons and, signed in,
 * /api/progression/seasons/me?season=N with the home season card's own keys
 * (["seasons", "overview"], ["seasons", N, "me"]), so the two share a cache.
 * The time left is the Seasons page's own (useTimeLeft, every 30 s).
 */
export function CountdownWidget() {
	const me = useMe();
	const overview = useQuery({
		queryFn: () => api.get<SeasonsResponse>(SEASONS_PATH),
		queryKey: ["seasons", "overview"],
		retry: false,
		staleTime: STALE_MS,
	});
	const season = overview.data?.current ?? null;
	const left = useTimeLeft(season?.endsAt ?? new Date(0).toISOString());
	const running = season !== null && season.status === "active" && left;

	let body: ReactNode;
	if (overview.isPending) {
		body = <WidgetLoading rows={2} />;
	} else if (overview.isError) {
		body = (
			<WidgetEmpty icon={HourglassIcon}>Could not load the season.</WidgetEmpty>
		);
	} else if (season && running) {
		const theme = seasonTheme(season);
		body = (
			<div className="space-y-2">
				<div className="flex items-center gap-3">
					{/* The season's own colour on the mark. */}
					<span className="contents" style={{ color: theme.color }}>
						<WidgetThumb className="text-current" icon={HourglassIcon} />
					</span>
					<span className="min-w-0">
						<span className="block truncate font-semibold text-sm">
							{theme.name}
						</span>
						<span className="mt-0.5 flex items-center gap-1.5 text-muted-foreground text-xs">
							<WidgetStatus tone="live">On now</WidgetStatus>
							Season {season.number}
						</span>
					</span>
				</div>
				<div>
					<p
						className="font-display font-extrabold text-4xl tabular-nums leading-tight"
						suppressHydrationWarning
					>
						{left}
					</p>
					<p className="text-muted-foreground text-xs">left in the season</p>
				</div>
				{me.isPending ? null : (
					<MyRank number={season.number} signedIn={Boolean(me.data)} />
				)}
			</div>
		);
	} else {
		body = (
			<WidgetEmpty icon={HourglassIcon}>No season is running.</WidgetEmpty>
		);
	}

	return (
		<WidgetCard
			action={<WidgetLink href={SEASONS_HREF}>See the season</WidgetLink>}
			title={HOME_WIDGET_TITLES.countdown}
		>
			{body}
		</WidgetCard>
	);
}
