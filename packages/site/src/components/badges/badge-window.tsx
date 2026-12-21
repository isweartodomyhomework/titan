"use client";

import { rebirthBoost, rebirthRule } from "@hype/contracts/rebirth";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Tabs, TabsList, TabsTrigger } from "@hype/ui/components/tabs";
import { useState } from "react";

import {
	careerRank,
	careerRankName,
} from "@/components/progression/level-badge-model";
import { formatNumberFull } from "@/lib/format";

import { familyValue, type Holder, useHolders } from "./badge-window-holders";
import {
	BADGE_FAMILIES,
	type BadgeFamily,
	type BadgePlace,
	badgePlace,
	badgeSteps,
	nextWords,
} from "./badge-window-model";
import type { BadgeWindowRequest } from "./badge-window-store";
import { FamilyList, StepBadge } from "./badge-window-tiles";

// The badge window (#773): every career, season and rebirth badge, like the
// streak tiers (streak-tiers-dialog.tsx). A dialog on a tablet or desktop; on
// a phone the shared dialog is a drawer of half the screen that scrolls
// inside, its header (title and family tabs) pinned. A chunk of its own,
// mounted at the first open (badge-window-host.tsx).

const FAMILY_NAMES: Record<BadgeFamily, string> = {
	career: "Career",
	rebirth: "Rebirth",
	season: "Season",
};

const FAMILY_NOTES: Record<BadgeFamily, string> = {
	career:
		"A new grade every 25 levels, six grades a tier, eight tiers. From level 1,201 a prestige step every 100 levels.",
	rebirth:
		"Start your career level over for a lasting career XP boost and a legendary chest. These badges are kept for good.",
	season:
		"This season's card. Its rim changes at levels 5, 15, 30 and 50; past 50, every 50 levels adds a star.",
};

const fmt = formatNumberFull;

/** A holder with no badge in the family yet (no rebirth, no season XP). */
function NoStanding({
	family,
	holder,
}: {
	family: BadgeFamily;
	holder: Holder;
}) {
	const who = holder.self ? "You" : holder.name;
	const first = rebirthRule(1).level;
	let none = `${who}: no season level to show yet.`;
	let hint = "Earn season XP in any game on titan.tf servers.";
	if (family === "rebirth") {
		const left = first - holder.career;
		none = `${who}: no rebirth yet.`;
		hint = `The first rebirth needs career level ${fmt(first)}${left > 0 ? `: ${fmt(left)} levels to go` : ""}.`;
	}
	return (
		<div className="rounded-2xl bg-muted px-3 py-2.5 text-sm">
			<p className="font-bold">{none}</p>
			<p className="text-muted-foreground text-xs">{hint}</p>
		</div>
	);
}

/** The holder's badge in words: what it is, and what comes next. */
function standingWords(
	family: BadgeFamily,
	holder: Holder,
	value: number,
	place: BadgePlace
): { title: string; detail: string } {
	const next = nextWords(family, place, fmt);
	if (family === "career") {
		return {
			detail: next,
			title: `${careerRankName(careerRank(value))}, level ${fmt(value)}`,
		};
	}
	if (family === "season") {
		const current = badgeSteps(family)[place.current];
		const where =
			holder.place && holder.seasonNumber
				? `, #${fmt(holder.place)} in Season ${fmt(holder.seasonNumber)}`
				: "";
		return {
			detail: next,
			title: `${current?.name ?? "Season"}, season level ${fmt(value)}${where}`,
		};
	}
	const rule = rebirthRule(value + 1);
	const left = rule.level - holder.career;
	const when = left > 0 ? `: ${fmt(left)} levels to go.` : ", ready now.";
	return {
		detail: `${next} Rebirth ${fmt(value + 1)} at career level ${fmt(rule.level)}${when}`,
		title: `${fmt(value)} ${value === 1 ? "rebirth" : "rebirths"}, ${rebirthBoost(value)}x career XP`,
	};
}

/** The holder's badge, what it is and how far the next one is. */
function Standing({ family, holder }: { family: BadgeFamily; holder: Holder }) {
	const value = familyValue(family, holder);
	if (value === null || (family === "rebirth" && value < 1)) {
		return <NoStanding family={family} holder={holder} />;
	}
	const place = badgePlace(family, value);
	const current = badgeSteps(family)[place.current];
	const { title, detail } = standingWords(family, holder, value, place);
	return (
		<div className="flex items-center gap-3 rounded-2xl bg-muted px-3 py-2.5">
			{current ? (
				<StepBadge
					earned
					family={family}
					interactive
					size={64}
					step={current}
				/>
			) : null}
			<div className="min-w-0 text-sm">
				<p className="font-bold">
					{holder.self ? "You" : holder.name}: {title}
				</p>
				<p className="text-muted-foreground text-xs">{detail}</p>
			</div>
		</div>
	);
}

export function BadgeWindow({
	open,
	onOpenChange,
	request,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	request: BadgeWindowRequest;
}) {
	const [family, setFamily] = useState<BadgeFamily>(request.family);
	// A new press opens on the family that was pressed.
	const [shown, setShown] = useState(request);
	if (shown !== request) {
		setShown(request);
		setFamily(request.family);
	}
	const { holder, viewer } = useHolders(request);
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>Badges</DialogTitle>
					<DialogDescription>{FAMILY_NOTES[family]}</DialogDescription>
					<Tabs
						onValueChange={(value) => setFamily(value as BadgeFamily)}
						value={family}
					>
						<TabsList className="w-full sm:w-fit">
							{BADGE_FAMILIES.map((f) => (
								<TabsTrigger key={f} value={f}>
									{FAMILY_NAMES[f]}
								</TabsTrigger>
							))}
						</TabsList>
					</Tabs>
				</DialogHeader>
				{holder ? <Standing family={family} holder={holder} /> : null}
				<FamilyList
					family={family}
					holder={holder}
					key={family}
					viewer={viewer}
				/>
			</DialogContent>
		</Dialog>
	);
}
