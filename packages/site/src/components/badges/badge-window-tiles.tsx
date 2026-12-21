"use client";

import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef } from "react";

import {
	LevelBadge3D,
	RebirthBadge3D,
} from "@/components/badges-3d/badge-3d-kinds";
import { formatNumberFull } from "@/lib/format";

import { familyValue, type Holder } from "./badge-window-holders";
import {
	type BadgeFamily,
	type BadgePlace,
	type BadgeStep,
	badgeEarned,
	badgePlace,
	badgeSteps,
	rebirthTerms,
	stepRange,
} from "./badge-window-model";

// The badge window's tiles (#773): every badge of a family in its groups,
// each with its range, earned or not, and where the holder stands.

const fmt = formatNumberFull;

/**
 * One badge drawn at a size, in 3D (#450) over its 2D drawing; not earned is
 * greyed. `interactive`: the window's big badge, which a drag turns.
 */
export function StepBadge({
	earned,
	family,
	interactive = false,
	size,
	step,
}: {
	earned: boolean;
	family: BadgeFamily;
	interactive?: boolean;
	size: number;
	step: BadgeStep;
}) {
	if (family === "rebirth") {
		return (
			<RebirthBadge3D
				calm={!interactive}
				earned={earned}
				interactive={interactive}
				rebirths={step.sample}
				size={size}
			/>
		);
	}
	return (
		<LevelBadge3D
			calm={!interactive}
			className={cn(!earned && "opacity-35 grayscale")}
			interactive={interactive}
			kind={family}
			level={step.sample}
			showNumber={false}
			size={size}
		/>
	);
}

/** What a rebirth badge asks for and gives. */
function RebirthTerms({ step }: { step: BadgeStep }) {
	const terms = rebirthTerms(step.from);
	return (
		<>
			<p className="text-[11px] text-muted-foreground leading-tight">
				Rebirth {fmt(step.from)} at level {fmt(terms.level)}
			</p>
			<p className="text-[11px] text-muted-foreground leading-tight">
				{terms.boost}x career XP, a legendary chest
			</p>
		</>
	);
}

/** Under a tile: the holder's place, or how far the next badge is. */
function StepMark({
	family,
	here,
	holder,
	next,
	place,
}: {
	family: BadgeFamily;
	here: boolean;
	holder: Holder | null;
	next: boolean;
	place: BadgePlace | null;
}) {
	if (here && holder) {
		return (
			<p className="streak-chip mx-auto mt-1.5 w-fit max-w-full truncate rounded-full px-2 font-bold text-[11px]">
				{holder.self ? "You are here" : `${holder.name} is here`}
			</p>
		);
	}
	if (!(next && place)) {
		return null;
	}
	const left = place.toNext;
	let words = `${fmt(left)} ${left === 1 ? "level" : "levels"} to go`;
	if (family === "rebirth") {
		words = `${fmt(left)} more ${left === 1 ? "rebirth" : "rebirths"}`;
	}
	return (
		<p className="mt-1.5 font-semibold text-[11px] text-foreground tabular-nums">
			{words}
		</p>
	);
}

/** The corner marks: earned (a tick), and the viewer's own badge. */
function TileCorners({
	earned,
	viewerHere,
}: {
	earned: boolean;
	viewerHere: boolean;
}) {
	return (
		<>
			{earned ? (
				<span
					className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-emerald-500 text-white"
					title="Earned"
				>
					<CheckIcon aria-hidden className="size-3" strokeWidth={3} />
					<span className="sr-only">Earned</span>
				</span>
			) : null}
			{viewerHere ? (
				<span className="absolute top-1.5 left-1.5 rounded-full bg-background px-1.5 font-semibold text-[10px] leading-4">
					You
				</span>
			) : null}
		</>
	);
}

function StepTile({
	family,
	holder,
	index,
	place,
	step,
	viewerHere,
}: {
	family: BadgeFamily;
	holder: Holder | null;
	index: number;
	place: BadgePlace | null;
	step: BadgeStep;
	/** The viewer's own step, when the window shows another player's. */
	viewerHere: boolean;
}) {
	const here = place?.current === index;
	const next = place?.next === index;
	const earned = place !== null && badgeEarned(place, index);
	const ref = useRef<HTMLLIElement>(null);
	// The holder's badge scrolls into view when the family opens.
	useEffect(() => {
		if (here) {
			ref.current?.scrollIntoView({ block: "center" });
		}
	}, [here]);
	return (
		<li
			aria-current={here ? "true" : undefined}
			className={cn(
				"relative flex min-w-0 flex-col items-center rounded-2xl px-2 pt-3 pb-2.5 text-center",
				here ? "bg-muted ring-2 ring-ring/60" : "bg-muted/40",
				next && "ring-1 ring-border"
			)}
			data-badge-step={step.key}
			data-earned={earned ? "" : undefined}
			ref={ref}
		>
			<TileCorners earned={earned} viewerHere={viewerHere} />
			<StepBadge earned={earned} family={family} size={48} step={step} />
			<p
				className={cn(
					"mt-1.5 max-w-full truncate font-bold text-xs",
					!earned && "text-muted-foreground"
				)}
			>
				{step.name}
			</p>
			{family === "rebirth" ? (
				<RebirthTerms step={step} />
			) : (
				<p className="text-[11px] text-muted-foreground tabular-nums leading-tight">
					{stepRange(family, step, fmt)}
				</p>
			)}
			<StepMark
				family={family}
				here={here}
				holder={holder}
				next={next}
				place={place}
			/>
		</li>
	);
}

const GRID: Record<string, string> = {
	Prestige: "grid-cols-3 sm:grid-cols-5",
	Rebirth: "grid-cols-2 sm:grid-cols-4",
	Rims: "grid-cols-3 sm:grid-cols-5",
	"Season prestige": "grid-cols-3 sm:grid-cols-5",
};

/** Every badge of a family, in its groups (the career tiers, prestige). */
export function FamilyList({
	family,
	holder,
	viewer,
}: {
	family: BadgeFamily;
	holder: Holder | null;
	viewer: Holder | null;
}) {
	const steps = badgeSteps(family);
	const value = holder ? familyValue(family, holder) : null;
	const place = value === null ? null : badgePlace(family, value);
	const viewerValue =
		viewer && !holder?.self && viewer.self ? familyValue(family, viewer) : null;
	const viewerPlace =
		viewerValue === null ? null : badgePlace(family, viewerValue);
	const groups: { name: string; items: [BadgeStep, number][] }[] = [];
	for (const [index, step] of steps.entries()) {
		const last = groups.at(-1);
		if (last?.name === step.group) {
			last.items.push([step, index]);
		} else {
			groups.push({ items: [[step, index]], name: step.group });
		}
	}
	return (
		<div className="space-y-4" data-badge-family={family}>
			{groups.map((group) => (
				<section key={group.name}>
					{groups.length > 1 ? (
						<h3 className="mb-2 font-semibold text-muted-foreground text-xs">
							{group.name}
						</h3>
					) : null}
					<ul
						className={cn(
							"grid gap-2",
							GRID[group.name] ?? "grid-cols-3 sm:grid-cols-6"
						)}
					>
						{group.items.map(([step, index]) => (
							<StepTile
								family={family}
								holder={holder}
								index={index}
								key={step.key}
								place={place}
								step={step}
								viewerHere={viewerPlace?.current === index}
							/>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}
