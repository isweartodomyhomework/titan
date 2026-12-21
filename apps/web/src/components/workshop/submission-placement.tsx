"use client";

// Where a new Workshop item goes when accepted, and its price there (#1352),
// on the normal submission form (sprays, trails, weapons and the rest). The
// Item Designer has the same picker; after creating, the submission page's
// placement panel changes it.
import type {
	WorkshopDestination,
	WorkshopPlacement,
} from "@hype/contracts/workshop-destinations";
import {
	DestinationPicker,
	type PlacementDraft,
	placementOfDraft,
} from "./destination-picker";
import { FormSection } from "./shared";

/** The `placement` a new item is sent with, once the live list has loaded. */
export function placementBody(
	draft: PlacementDraft,
	destinations: readonly WorkshopDestination[] | undefined
): { placement?: WorkshopPlacement } {
	return destinations
		? { placement: placementOfDraft(draft, destinations) }
		: {};
}

export function PlacementSection({
	onChange,
	value,
}: {
	onChange: (value: PlacementDraft) => void;
	value: PlacementDraft;
}) {
	return (
		<FormSection
			description="Accepted items go there straight away. Moderators may change the destination or price before accepting."
			title="Where it goes"
		>
			<DestinationPicker onChange={onChange} value={value} />
		</FormSection>
	);
}
