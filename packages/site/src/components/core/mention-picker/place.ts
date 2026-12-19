/**
 * Where the @ picker's list goes (#770). Pure numbers, so it is tested
 * without a browser: the caret's box, the part of the page the screen shows
 * (on a phone, what the keyboard leaves: `visualViewport`) and the list's
 * size give its place.
 */

/** Room kept between the list and the edge of the screen. */
const MARGIN = 8;
/** Room between the caret and the list. */
const GAP = 6;
/** Below this much room on its side, the list goes to the other side. */
const MIN_ROOM = 120;

/** The caret's box, in page client coordinates. */
export interface CaretBox {
	bottom: number;
	left: number;
	top: number;
}

/** The part of the page on screen, in the same coordinates. */
export interface ScreenBox {
	height: number;
	left: number;
	top: number;
	width: number;
}

export interface ListPlace {
	left: number;
	maxHeight: number;
	/** "above": `top` is the list's bottom edge (draw it moved up by 100%). */
	side: "above" | "below";
	top: number;
	width: number;
}

const clamp = (value: number, low: number, high: number): number =>
	Math.min(Math.max(value, low), Math.max(low, high));

/**
 * The list's place next to the caret, on the `prefer` side when it fits and
 * on the side with more room when not, always inside what the screen shows:
 * above a phone keyboard, never under it.
 */
export function placeList(
	caret: CaretBox,
	screen: ScreenBox,
	size: { height: number; width: number },
	prefer: "above" | "below" = "below"
): ListPlace {
	const roomBelow = screen.top + screen.height - caret.bottom - GAP - MARGIN;
	const roomAbove = caret.top - screen.top - GAP - MARGIN;
	const fits = (room: number) => room >= Math.min(size.height, MIN_ROOM);
	const other = prefer === "below" ? "above" : "below";
	const roomOf = (where: "above" | "below") =>
		where === "below" ? roomBelow : roomAbove;
	let side: "above" | "below" = prefer;
	if (!fits(roomOf(prefer)) && roomOf(other) > roomOf(prefer)) {
		side = other;
	}
	const width = Math.min(size.width, screen.width - MARGIN * 2);
	const left = clamp(
		caret.left,
		screen.left + MARGIN,
		screen.left + screen.width - MARGIN - width
	);
	const top =
		side === "below"
			? clamp(caret.bottom + GAP, screen.top, screen.top + screen.height)
			: clamp(caret.top - GAP, screen.top, screen.top + screen.height);
	return {
		left,
		maxHeight: Math.max(0, Math.min(size.height, roomOf(side))),
		side,
		top,
		width,
	};
}

/** What the screen shows of the page: the visual viewport, when there is one. */
export function screenBox(): ScreenBox {
	const view = window.visualViewport;
	if (view) {
		return {
			height: view.height,
			left: view.offsetLeft,
			top: view.offsetTop,
			width: view.width,
		};
	}
	return {
		height: window.innerHeight,
		left: 0,
		top: 0,
		width: window.innerWidth,
	};
}
