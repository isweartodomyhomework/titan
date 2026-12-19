// The sidebar flyout's rules (nav-flyout.tsx, titan#893), kept apart from
// React so they can be tested.

/** A pointer resting this long on a row opens its flyout (no flicker). */
export const FLYOUT_OPEN_MS = 140;
/** Leaving the row or the flyout closes it this much later, so the pointer
 *  can cross the gap between them. */
export const FLYOUT_CLOSE_MS = 220;
/** The flyout's distance from the open rail's edge and the window's edges. */
export const FLYOUT_GAP = 8;
/** The open rail: its 4rem icon column plus 13rem of labels (src/rail.css). */
export const RAIL_OPEN_REM = 17;

/**
 * Where a key moves the focus inside a flyout of `count` links, from link
 * `index` (-1: none of them). A number is the next link (the ends wrap
 * round), "close" closes it and goes back to the row, null leaves the key
 * alone (Tab, letters).
 */
export function flyoutStep(
	key: string,
	index: number,
	count: number
): number | "close" | null {
	if (key === "Escape" || key === "ArrowLeft") {
		return "close";
	}
	if (count <= 0) {
		return null;
	}
	switch (key) {
		case "ArrowDown":
			return index < 0 ? 0 : (index + 1) % count;
		case "ArrowUp":
			return index <= 0 ? count - 1 : index - 1;
		case "Home":
			return 0;
		case "End":
			return count - 1;
		default:
			return null;
	}
}

/** Keys on a row that open its flyout and move into it. */
export const isFlyoutEnterKey = (key: string) =>
	key === "ArrowRight" || key === "ArrowDown";

/**
 * The flyout's top: level with its row, moved up only as far as it must to
 * stay `gap` inside a window `viewport` tall, and never above the top edge.
 */
export function flyoutTop(
	rowTop: number,
	height: number,
	viewport: number,
	gap = FLYOUT_GAP
): number {
	return Math.max(gap, Math.min(rowTop, viewport - gap - height));
}

/**
 * The flyout's left edge: `gap` past the open rail. `railLeft` and `pad`
 * are the rail's left edge and left padding; `rem` the root font size. The
 * quiet look's rail is always open at its own width: pass its right edge.
 */
export function flyoutLeft({
	gap = FLYOUT_GAP,
	pad,
	quietRight,
	railLeft,
	rem,
}: {
	gap?: number;
	pad: number;
	quietRight?: number;
	railLeft: number;
	rem: number;
}): number {
	if (quietRight !== undefined) {
		return quietRight + gap;
	}
	return railLeft + pad + RAIL_OPEN_REM * rem + gap;
}
