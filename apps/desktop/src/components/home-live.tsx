import { Button } from "@hype/ui/components/button";
import { cn } from "cn";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { formatNumberFull } from "../lib/format";
import type { LiveGoal, LiveLegend, LiveRaid } from "../lib/live-events";
import {
	LIVE_PATHS,
	liveCount,
	percentLabel,
	percentOf,
	players,
	raidEndsAt,
	timeLeft,
} from "../lib/live-events";
import { useLiveEvents } from "../lib/queries";
import { openSitePage } from "../lib/site-pages";
import { Picture } from "./picture";
import "./home-live.css";

// The #892 card design (Designer, 19 Dec) in the launcher's tokens. Widths
// are the row's own (`@container`): one column under 40rem, two from 40rem
// (the legend over both), the legend wider beside the others from 64rem.
const SHELL =
	"relative flex min-w-0 gap-3 overflow-hidden rounded-3xl bg-card p-4";
const CHIP =
	"inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold text-[11px] uppercase";
const TITLE =
	"truncate font-display font-extrabold text-lg uppercase leading-none";
const BODY = "text-muted-foreground text-xs";
const PILL = "h-9 rounded-full px-4 font-semibold";
const TRACK = "h-2.5 overflow-hidden rounded-full bg-foreground/10";
const FILL = "block h-full rounded-full transition-[width] duration-500";
const ART =
	"size-18 shrink-0 rounded-2xl object-cover object-top @min-[40rem]:absolute @min-[40rem]:inset-y-0 @min-[40rem]:left-0 @min-[40rem]:h-full @min-[40rem]:w-2/5 @min-[40rem]:rounded-none";
const FADE =
	"pointer-events-none absolute inset-y-0 left-0 hidden w-2/5 bg-gradient-to-r from-transparent to-card @min-[40rem]:block";

const COLUMNS: Record<number, string> = {
	1: "grid-cols-1",
	2: "grid-cols-1 @min-[40rem]:grid-cols-2",
	3: "grid-cols-1 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-[1.4fr_1fr_1fr]",
};

/** Re-renders every half minute, so "ends in" stays true between fetches. */
function useNow() {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 30_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}

/**
 * What is live on titan.tf (#892), at the top of Home: the legend awake
 * today, the daily raid and the community goal, as on the site's Play page.
 * A card hides when nothing of its kind runs; with none there is no row and
 * no gap, and nothing shows while it loads.
 */
export function HomeLive() {
	const events = useLiveEvents().data;
	const now = useNow();
	const count = liveCount(events);
	if (!events || count === 0) {
		return null;
	}
	return (
		<section
			aria-label="Live now"
			className="@container"
			data-testid="home-live"
		>
			<div className={cn("grid gap-3", COLUMNS[count])}>
				{events.legend ? (
					<LegendCard legend={events.legend} wide={count === 3} />
				) : null}
				{events.raid ? <RaidCard now={now} raid={events.raid} /> : null}
				{events.goal ? <GoalCard goal={events.goal} now={now} /> : null}
			</div>
		</section>
	);
}

/** The legend's health bar from the site, also the goal's. */
function Bar({
	children,
	fill,
	label,
	percent,
}: {
	children: ReactNode;
	fill: string;
	label: string;
	percent: number;
}) {
	return (
		<div>
			<div
				aria-label={label}
				aria-valuemax={100}
				aria-valuemin={0}
				aria-valuenow={Math.round(percent)}
				aria-valuetext={percentLabel(percent)}
				className={TRACK}
				role="progressbar"
			>
				<span className={cn(FILL, fill)} style={{ width: `${percent}%` }} />
			</div>
			<p className={cn(BODY, "mt-1 flex justify-between gap-2")}>
				{children}
				<b className="text-foreground">{percentLabel(percent)}</b>
			</p>
		</div>
	);
}

function Open({ label, path }: { label: string; path: string }) {
	return (
		<Button
			className={PILL}
			onClick={() => openSitePage(path)}
			variant="secondary"
		>
			{label}
		</Button>
	);
}

/** "2X gems and XP · ends in 14 h 39 min": only the parts known. */
const joined = (...parts: (string | null)[]) =>
	parts.filter(Boolean).join(" · ");

const endsIn = (left: string | null) => (left ? `ends in ${left}` : null);

function LegendCard({ legend, wide }: { legend: LiveLegend; wide: boolean }) {
	const [broken, setBroken] = useState<string | null>(null);
	const art = legend.art && legend.art !== broken ? legend.art : null;
	const percent = percentOf(legend.health, legend.maxHealth);
	return (
		<section
			aria-label={`Legend of the day: ${legend.name}`}
			className={cn(
				SHELL,
				"@min-[40rem]:col-span-2",
				wide && "@min-[64rem]:col-span-1",
				art && "@min-[40rem]:pl-[calc(40%+1rem)]"
			)}
		>
			{art ? (
				<>
					<Picture
						alt={legend.name}
						className={ART}
						onError={() => setBroken(art)}
						referrerPolicy="no-referrer"
						size={[288, 288]}
						src={art}
					/>
					<span aria-hidden="true" className={FADE} />
				</>
			) : null}
			<div className="flex min-w-0 flex-1 flex-col gap-2">
				<p className="flex items-center gap-2 text-xs">
					<span className={cn(CHIP, "bg-destructive/15 text-destructive")}>
						<span
							aria-hidden="true"
							className="size-1.5 animate-pulse rounded-full bg-current"
						/>
						Awake
					</span>
					{legend.phaseLabel ? <b>{legend.phaseLabel}</b> : null}
				</p>
				<div className="min-w-0">
					<h2 className={TITLE}>{legend.name}</h2>
					{legend.numeral ? (
						<p className={cn(BODY, "mt-1")}>Legend {legend.numeral}</p>
					) : null}
				</div>
				<Bar
					fill="bg-destructive"
					label={`${legend.name}: health left`}
					percent={percent}
				>
					<span>
						{formatNumberFull(legend.health)} of{" "}
						{formatNumberFull(legend.maxHealth)}
					</span>
				</Bar>
				<div className="flex flex-wrap gap-2">
					<Open label="Fight" path={LIVE_PATHS.legend} />
				</div>
			</div>
		</section>
	);
}

function RaidCard({ now, raid }: { now: number; raid: LiveRaid }) {
	const left = timeLeft(raidEndsAt(raid), now);
	return (
		<section aria-label="Daily raid" className={SHELL}>
			<div className="flex min-w-0 flex-1 flex-col gap-2">
				<p>
					<span className={cn(CHIP, "bg-foreground/10")}>Daily raid 2X</span>
				</p>
				<h2 className={TITLE}>{raid.gamemode}</h2>
				<p className={BODY}>{joined("2X gems and XP", endsIn(left))}</p>
				<div className="mt-auto flex flex-wrap gap-2">
					<Open label="See servers" path={LIVE_PATHS.raid} />
				</div>
			</div>
		</section>
	);
}

function GoalCard({ goal, now }: { goal: LiveGoal; now: number }) {
	const left = timeLeft(goal.expiresAt, now);
	return (
		<section aria-label={`Community goal: ${goal.name}`} className={SHELL}>
			<div className="flex min-w-0 flex-1 flex-col gap-2">
				<p>
					<span className={cn(CHIP, "bg-foreground/10")}>Community goal</span>
				</p>
				<h2 className={TITLE}>{goal.name}</h2>
				<Bar
					fill="ln-live-accent"
					label={`${goal.name}: community progress`}
					percent={goal.percent}
				>
					<span>
						{formatNumberFull(goal.progress)} of {formatNumberFull(goal.goal)}
					</span>
				</Bar>
				<div className={cn(BODY, "flex items-center gap-2")}>
					{goal.avatars.length > 0 ? (
						<span aria-hidden="true" className="flex pl-1.5">
							{goal.avatars.map((avatar) => (
								<Picture
									alt=""
									className="-ml-1.5 size-5 rounded-full ring-2 ring-card"
									key={avatar}
									referrerPolicy="no-referrer"
									size={[20, 20]}
									src={avatar}
								/>
							))}
						</span>
					) : null}
					<span className="flex min-w-0 flex-col tabular-nums leading-tight">
						<span className="truncate">{players(goal.participants)}</span>
						{left ? (
							<span className="whitespace-nowrap">{endsIn(left)}</span>
						) : null}
					</span>
				</div>
				<div className="mt-auto flex flex-wrap gap-2">
					<Open label="Open goal" path={LIVE_PATHS.goal} />
				</div>
			</div>
		</section>
	);
}
