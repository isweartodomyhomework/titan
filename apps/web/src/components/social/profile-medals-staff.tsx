"use client";

import { StaffLevelBadge } from "@/components/progression/staff-level-badge";
import { formatNumberFull } from "@/lib/format";

import {
	BadgeDetails,
	BadgePopover,
	POPOVER_ART,
} from "./profile-medal-popover";
import type {
	StaffLevelItem,
	StaffLevelShelf,
} from "./profile-medals-staff-model";

/** A level badge's picture on the card (px), as big as a medal's. */
const ART = 52;

/**
 * One shelf of level badges (#1333) on the profile's Medals card: the Team
 * levels of a staff member or the contributor levels, laid out like a medal
 * shelf. Each badge opens a popover on it, a bottom sheet on phones.
 */
export function StaffLevelShelfView({
	shelf,
	who,
}: {
	shelf: StaffLevelShelf;
	/** Whose badges: "You", or the player's name. */
	who: string;
}) {
	const id = `profile-medals-${shelf.id}-levels`;
	return (
		<section aria-labelledby={id} className="space-y-1.5">
			<div className="flex items-baseline justify-between gap-2">
				<h3 className="font-semibold text-xs" id={id}>
					{shelf.title}
				</h3>
				<span className="text-muted-foreground text-xs tabular-nums">
					{formatNumberFull(shelf.items.length)}
				</span>
			</div>
			<ul className="grid grid-cols-4 gap-1">
				{shelf.items.map((item) => (
					<li className="flex" key={item.id} title={item.caption}>
						<BadgePopover
							details={(showName) => (
								<StaffLevelDetails item={item} showName={showName} who={who} />
							)}
							title={item.name}
						>
							<span className="flex w-full flex-col items-center gap-1 rounded-md px-0.5 py-1 text-center transition-colors hover:bg-muted/60">
								<StaffLevelBadge {...item.target} decorative size={ART} />
								<span className="line-clamp-2 text-[11px] text-muted-foreground leading-tight">
									{item.caption}
								</span>
							</span>
						</BadgePopover>
					</li>
				))}
			</ul>
		</section>
	);
}

function StaffLevelDetails({
	item,
	showName,
	who,
}: {
	item: StaffLevelItem;
	showName: boolean;
	who: string;
}) {
	return (
		<BadgeDetails
			art={<StaffLevelBadge {...item.target} decorative size={POPOVER_ART} />}
			how={item.inspection.how}
			inspection={item.inspection}
			name={item.name}
			progressLabel={`Progress to the next ${item.target.kind === "admin" ? "team" : "contributor"} level`}
			showName={showName}
			who={who}
		/>
	);
}
