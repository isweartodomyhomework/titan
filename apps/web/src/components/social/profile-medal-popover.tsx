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

/** The medal's picture in the popover (px). */
const ART = 72;

const TRIGGER =
	"flex w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * One career, season or rebirth medal of the profile's Medals card, inspected
 * on its own (#1331): its name and tier, how it is earned and how far the
 * player is from the next. A popover, a bottom sheet on phones. Every badge
 * of the family opens from the level chips in the profile header.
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
				<BottomSheet onOpenChange={setOpen} open={open} title={medal.name}>
					<SheetBody className="px-4 pt-2 pb-4">
						<MedalDetails inspection={inspection} medal={medal} who={who} />
					</SheetBody>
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
				<MedalDetails
					inspection={inspection}
					medal={medal}
					showName
					who={who}
				/>
			</PopoverContent>
		</Popover>
	);
}

function MedalDetails({
	inspection,
	medal,
	showName = false,
	who,
}: {
	inspection: MedalInspection;
	medal: Medal;
	/** Names the medal (the sheet names it in its own title). */
	showName?: boolean;
	who: string;
}) {
	return (
		<div className="space-y-3 text-sm">
			<div className="flex items-center gap-3">
				<MedalArt3D art={medal.art} calm size={ART} />
				<div className="min-w-0 space-y-0.5">
					{showName ? <p className="font-semibold">{medal.name}</p> : null}
					<p className="text-muted-foreground text-xs">{inspection.tier}</p>
					<p className="text-muted-foreground text-xs tabular-nums">
						{inspection.range}
					</p>
				</div>
			</div>
			<div className="space-y-0.5">
				<p className="font-medium text-xs">How to earn it</p>
				<p className="text-muted-foreground text-xs">{medal.how}</p>
				{medal.detail ? (
					<p className="text-muted-foreground text-xs">{medal.detail}</p>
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
					<Progress
						aria-label={`Progress to the next ${medal.family} medal`}
						value={inspection.percent}
					/>
				)}
				<p className="text-muted-foreground text-xs">{inspection.next}</p>
			</div>
		</div>
	);
}
