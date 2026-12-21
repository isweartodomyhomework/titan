// Where the 25 presents sit in the fireplace room (./scene.tsx). Placed by
// hand, not generated: four small ones on the mantel, two on the window
// sill, four on the floor by the window and the hearth, the two biggest (24
// and 25) on the rug in front of the fire, and the rest under the tree in
// three rows. The days are mixed over the spots so finding today's present
// is part of the fun; the drawing order runs back to front.
import { type PresentBox, presentGeometry } from "./present-art";

/** The room's drawing size, in SVG units. */
export const SCENE = { floor: 470, height: 640, width: 1200 } as const;

export type PresentSpot = "mantel" | "sill" | "floor" | "rug" | "tree";

export interface PlacedPresent {
	/** The tappable area: the whole present with its bow, in scene units. */
	box: { h: number; w: number; x: number; y: number };
	day: number;
	present: PresentBox;
	spot: PresentSpot;
	/** Which paper (./present-wraps.tsx). */
	wrap: number;
}

type Slot = [
	day: number,
	spot: PresentSpot,
	x: number,
	y: number,
	w: number,
	h: number,
	d: number,
	wrap: number,
];

/** Back to front, so nearer presents are drawn over farther ones. */
const SLOTS: readonly Slot[] = [
	[7, "mantel", 418, 181, 40, 32, 22, 2],
	[1, "mantel", 470, 181, 34, 26, 20, 0],
	[15, "mantel", 690, 181, 36, 30, 20, 7],
	[10, "mantel", 738, 181, 42, 28, 22, 4],
	[4, "sill", 98, 344, 50, 38, 24, 1],
	[19, "sill", 212, 344, 44, 44, 22, 8],
	[9, "tree", 842, 512, 52, 40, 26, 3],
	[20, "tree", 918, 512, 46, 44, 26, 6],
	[5, "tree", 990, 512, 56, 38, 26, 9],
	[14, "tree", 1074, 512, 48, 42, 26, 2],
	[12, "floor", 52, 574, 64, 50, 34, 5],
	[2, "floor", 268, 566, 56, 46, 30, 3],
	[3, "tree", 808, 568, 58, 44, 30, 8],
	[13, "tree", 896, 568, 50, 40, 28, 1],
	[21, "tree", 978, 568, 62, 48, 30, 0],
	[8, "tree", 1070, 568, 52, 42, 28, 7],
	[23, "tree", 1150, 568, 34, 36, 22, 4],
	[17, "floor", 350, 618, 60, 44, 30, 6],
	[22, "floor", 150, 622, 82, 56, 40, 9],
	[25, "rug", 452, 628, 128, 92, 62, 0],
	[24, "rug", 640, 620, 96, 70, 48, 1],
	[16, "tree", 786, 632, 70, 50, 34, 5],
	[6, "tree", 888, 632, 56, 46, 30, 2],
	[11, "tree", 976, 632, 78, 54, 36, 6],
	[18, "tree", 1090, 632, 60, 44, 30, 3],
];

const PRESENTS: readonly PlacedPresent[] = SLOTS.map(
	([day, spot, x, y, w, h, d, wrap]) => {
		const present = { d, h, w, x, y };
		const g = presentGeometry(present);
		// The bow stands about half its size above the lid's middle.
		const top = Math.round(g.top + g.dy - Math.max(8, w * 0.27) * 0.5);
		return {
			box: { h: y + 2 - top, w: w + Math.round(g.dx), x, y: top },
			day,
			present,
			spot,
			wrap,
		};
	}
);

/** The presents of the room, back to front. */
export const cabinPresents = (): readonly PlacedPresent[] => PRESENTS;

/** One day's present. */
export const placedPresent = (day: number): PlacedPresent | undefined =>
	PRESENTS.find((p) => p.day === day);
