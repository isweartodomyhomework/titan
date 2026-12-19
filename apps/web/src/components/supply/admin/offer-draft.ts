// The offer form's state and its translation to the API body. Pure, so the
// conversions (dollars to cents, UTC date fields, empty = none) are testable.
import { dollarsToCents } from "@hype/contracts/money";
import {
	SUPPLY_MIN_DELIVERY_HOURS,
	type SupplyAdminOffer,
	type SupplyLimitPeriod,
} from "@hype/contracts/supply";

import { fromUtcInput, toUtcInput } from "../format";

export interface OfferLine {
	id: string;
	image: string;
	name: string;
	quality: string;
	quantity: number;
}

export interface OfferDraft {
	currency: "credits" | "gems";
	endsAt: string;
	exclusive: boolean;
	hours: string;
	limit: string;
	/** What the per-player limit counts: the whole sale or one UTC day. */
	limitPeriod: SupplyLimitPeriod;
	lines: OfferLine[];
	pitch: string;
	price: string;
	sort: string;
	startsAt: string;
	stock: string;
	title: string;
}

const WHOLE = /^\d+$/;

/** A whole number typed into a field, or null when empty or not one. */
export const whole = (value: string): number | null =>
	WHOLE.test(value.trim()) ? Number(value.trim()) : null;

function priceInput(offer: SupplyAdminOffer | null): string {
	if (!offer) {
		return "";
	}
	return offer.currency === "gems"
		? String(offer.price)
		: (offer.price / 100).toFixed(2);
}

/** The form as it opens: empty for a new offer, filled from `offer` to edit. */
export const draftOf = (offer: SupplyAdminOffer | null): OfferDraft => ({
	currency: offer?.currency ?? "credits",
	endsAt: toUtcInput(offer?.endsAt),
	exclusive: offer?.exclusive ?? true,
	// An offer saved before the 1 day floor opens at the floor.
	hours: String(Math.max(SUPPLY_MIN_DELIVERY_HOURS, offer?.deliveryHours ?? 0)),
	limit: offer?.perPlayerLimit ? String(offer.perPlayerLimit) : "",
	limitPeriod: offer?.limitPeriod ?? "offer",
	lines: [],
	pitch: offer?.pitch ?? "",
	price: priceInput(offer),
	sort: String(offer?.sort ?? 0),
	startsAt: toUtcInput(offer?.startsAt),
	stock: "",
	title: offer?.title ?? "",
});

/** The price as the API wants it (cents, or whole gems); null when invalid. */
export const priceOf = (draft: OfferDraft): number | null =>
	draft.currency === "gems"
		? whole(draft.price) || null
		: dollarsToCents(draft.price);

/** Body of PATCH /offers/:id (`editing`) or POST /offers. */
export function offerBody(draft: OfferDraft, editing: boolean) {
	const perPlayerLimit = whole(draft.limit);
	const terms = {
		deliveryHours: whole(draft.hours) ?? SUPPLY_MIN_DELIVERY_HOURS,
		endsAt: fromUtcInput(draft.endsAt),
		exclusive: draft.exclusive,
		// Without a limit there is nothing to count per day.
		limitPeriod: perPlayerLimit ? draft.limitPeriod : ("offer" as const),
		perPlayerLimit,
		pitch: draft.pitch.trim(),
		price: priceOf(draft) ?? 0,
		sort: Number(draft.sort) || 0,
		title: draft.title.trim(),
	};
	const startsAt = fromUtcInput(draft.startsAt);
	if (editing) {
		return startsAt ? { ...terms, startsAt } : terms;
	}
	return {
		...terms,
		currency: draft.currency,
		items: draft.lines.map((l) => ({ itemId: l.id, quantity: l.quantity })),
		startsAt,
		stockTotal: whole(draft.stock),
	};
}

/** The form's own checks, by field id (null = fine). */
export function draftErrors(
	draft: OfferDraft,
	editing: boolean,
	now: number
): { ends: string | null; items: string | null; price: string | null } {
	const starts = fromUtcInput(draft.startsAt);
	const ends = fromUtcInput(draft.endsAt);
	const from = starts ? Date.parse(starts) : now;
	return {
		ends:
			ends && Date.parse(ends) <= from
				? "The sale must end after it starts."
				: null,
		items:
			!editing && draft.lines.length === 0 ? "Add at least one item." : null,
		price:
			priceOf(draft) === null
				? "Enter a price above zero. Credits take at most 2 decimals, gems none."
				: null,
	};
}
