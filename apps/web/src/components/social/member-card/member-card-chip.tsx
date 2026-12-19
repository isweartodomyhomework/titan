"use client";

import { padMemberNumber } from "@hype/contracts/member-card";
import dynamic from "next/dynamic";
import { useState } from "react";

import { preloadChunk, useOpenedOnce } from "@/components/core/lazy-dialog";
import type { NumberedCard } from "./numbered";

// The card opens on a tap, so the dialog (card, tilt, share) is its own chunk,
// loaded the first time it opens: the profile's first load stays as it was.
const loadDialog = () => import("./member-card-dialog");
const MemberCardDialog = dynamic(
	() => loadDialog().then((m) => m.MemberCardDialog),
	{ ssr: false }
);
const preloadDialog = preloadChunk(loadDialog);

/**
 * "#042" with a swatch of the card's metal, in the profile's details line.
 * Opens the player's Titan 3 card.
 */
export function MemberCardChip({
	card,
	own,
}: {
	card: NumberedCard;
	own: boolean;
}) {
	const [open, setOpen] = useState(false);
	const mounted = useOpenedOnce(open);
	const label = `#${padMemberNumber(card.number)}`;
	return (
		<>
			<button
				aria-haspopup="dialog"
				className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium text-foreground text-xs tabular-nums outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => setOpen(true)}
				onFocus={preloadDialog}
				onPointerEnter={preloadDialog}
				title="Titan 3 player card"
				type="button"
			>
				<span
					aria-hidden="true"
					className="mc-swatch"
					data-finish={card.finish}
				/>
				<span className="sr-only">Titan 3 player card </span>
				{label}
			</button>
			{mounted ? (
				<MemberCardDialog
					card={card}
					onOpenChange={setOpen}
					open={open}
					own={own}
				/>
			) : null}
		</>
	);
}
