"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { Progress } from "@hype/ui/components/progress";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { type ReactNode, useState } from "react";

import type { Medal } from "@/components/inventory/medals/medal-catalog";
import { MedalArt3D } from "@/components/inventory/medals/medal-model";

import type { MedalInspection } from "./profile-medals-model";

/** The badge's picture in the popover (px). */
export const POPOVER_ART = 72;

const TRIGGER =
	"flex w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** What a popover says about one badge: its place, range, holder and way on. */
export interface BadgeInspection {
	next: string;
	percent: number | null;
	range: string;
	standing: string;
	tier: string;
}

/**
 * One badge of the profile's Medals card, inspected on its own (#1331): a
 * popover, a bottom sheet on phones. `details` draws the inside; it names
 * the badge itself only in the popover (the sheet's title names it).
 */
export function BadgePopover({
	children,
	details,
	title,
}: {
	/** The badge as the card shows it: the trigger. */
	children: ReactNode;
	details: (showName: boolean) => ReactNode;
	/** The badge's name, the sheet's title on phones. */
	title: string;
}) {
	const [open, setOpen] = useState(false);
	const phone = useIsMobile();
	if (phone) {
		return (
			<>
				<button
					aria-expanded={open}
					aria-haspopup="dialog"
					className={TRIGGER}
					onClick={() => setOpen(true)}
					type="button"
				>
					{children}
				</button>
				<BottomSheet onOpenChange={setOpen} open={open} title={title}>
					<SheetBody className="px-4 pt-2 pb-4">{details(false)}</SheetBody>
				</BottomSheet>
			</>
		);
	}
	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger aria-haspopup="dialog" className={TRIGGER}>
				{children}
			</PopoverTrigger>
			<PopoverContent align="start" className="w-80 p-3">
				{details(true)}
			</PopoverContent>
		</Popover>
	);
}

/**
 * One career, season or rebirth medal of the profile's Medals card, inspected
 * on its own (#1331): its name and tier, how it is earned and how far the
 * player is from the next. Every badge of the family opens from the level
 * chips in the profile header.
 */
export function ProfileMedalPopover({
	children,
	inspection,
	medal,
	who,
}: {
	/** The medal as the card shows it: the trigger. */
	children: ReactNode;
	inspection: MedalInspection;
	medal: Medal;
	/** Whose medal: "You", or the player's name. */
	who: string;
}) {
	return (
		<BadgePopover
			details={(showName) => (
				<BadgeDetails
					art={<MedalArt3D art={medal.art} calm size={POPOVER_ART} />}
					detail={medal.detail}
					how={medal.how}
					inspection={inspection}
					name={medal.name}
					progressLabel={`Progress to the next ${medal.family} medal`}
					showName={showName}
					who={who}
				/>
			)}
			title={medal.name}
		>
			{children}
		</BadgePopover>
	);
}

/** The inside of a badge's popover: picture, tier, how to earn it, progress. */
export function BadgeDetails({
	art,
	detail = null,
	how,
	inspection,
	name,
	progressLabel,
	showName = false,
	who,
}: {
	art: ReactNode;
	/** One more line under how to earn it ("Season 3 and Season 5"). */
	detail?: string | null;
	how: string;
	inspection: BadgeInspection;
	name: string;
	/** The progress bar's accessible name. */
	progressLabel: string;
	/** Names the badge (the sheet names it in its own title). */
	showName?: boolean;
	/** Whose badge: "You", or the player's name. */
	who: string;
}) {
	return (
		<div className="space-y-3 text-sm">
			<div className="flex items-center gap-3">
				{art}
				<div className="min-w-0 space-y-0.5">
					{showName ? <p className="font-semibold">{name}</p> : null}
					<p className="text-muted-foreground text-xs">{inspection.tier}</p>
					<p className="text-muted-foreground text-xs tabular-nums">
						{inspection.range}
					</p>
				</div>
			</div>
			<div className="space-y-0.5">
				<p className="font-medium text-xs">How to earn it</p>
				<p className="text-muted-foreground text-xs">{how}</p>
				{detail ? (
					<p className="text-muted-foreground text-xs">{detail}</p>
				) : null}
			</div>
			<div className="space-y-1.5">
				<p className="text-xs">
					<span className="font-medium">{who}: </span>
					<span className="text-muted-foreground tabular-nums">
						{inspection.standing}
					</span>
				</p>
				{inspection.percent === null ? null : (
					<Progress aria-label={progressLabel} value={inspection.percent} />
				)}
				<p className="text-muted-foreground text-xs">{inspection.next}</p>
			</div>
		</div>
	);
}
