// The gift-opening sequence as a list of beats. Plain TypeScript (no React),
// so the order and the timing are tested without rendering.

/**
 * `ready`: wrapped, waiting for the tap. `shake`: rattling while the open
 * request runs. `untie`: the ribbon comes off. `lid`: the lid pops. `item`:
 * one item rises out (index into the gift). `sender`: who sent it.
 * `summary`: everything at once, with the share and the replay.
 */
export type OpeningBeat =
	| { kind: "ready" }
	| { kind: "shake" }
	| { kind: "untie" }
	| { kind: "lid" }
	| { index: number; kind: "item" }
	| { kind: "sender" }
	| { kind: "summary" };

/** How long each beat holds before the next one, in ms. */
export const BEAT_MS = {
	item: 1700,
	lid: 750,
	/** The least time the parcel shakes, even when the answer is quicker. */
	shake: 1100,
	sender: 2600,
	untie: 800,
} as const;

/** The beat after `beat` for a gift of `itemCount` items. */
export function nextBeat(beat: OpeningBeat, itemCount: number): OpeningBeat {
	switch (beat.kind) {
		case "ready":
			return { kind: "shake" };
		case "shake":
			return { kind: "untie" };
		case "untie":
			return { kind: "lid" };
		case "lid":
			return itemCount > 0 ? { index: 0, kind: "item" } : { kind: "sender" };
		case "item":
			return beat.index + 1 < itemCount
				? { index: beat.index + 1, kind: "item" }
				: { kind: "sender" };
		default:
			return { kind: "summary" };
	}
}

/** How long `beat` holds on its own, or null when it waits for the viewer or the server. */
export function beatHold(beat: OpeningBeat): number | null {
	switch (beat.kind) {
		case "untie":
		case "lid":
		case "item":
		case "sender":
			return BEAT_MS[beat.kind];
		default:
			return null;
	}
}

/** Items already out of the parcel at `beat` (they sit in the row on top). */
export function itemsOut(beat: OpeningBeat, itemCount: number): number {
	if (beat.kind === "item") {
		return beat.index;
	}
	return beat.kind === "sender" || beat.kind === "summary" ? itemCount : 0;
}

/** The parcel's look at `beat`. */
export function parcelPhaseAt(
	beat: OpeningBeat
): "waiting" | "shake" | "untie" | "open" {
	switch (beat.kind) {
		case "ready":
			return "waiting";
		case "shake":
			return "shake";
		case "untie":
			return "untie";
		default:
			return "open";
	}
}
