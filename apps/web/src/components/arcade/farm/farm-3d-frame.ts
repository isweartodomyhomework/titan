/**
 * Titan Farm in 3D: fitting the bed onto the page's plot box. Plain numbers
 * (no three.js, no DOM), so tests can read them.
 *
 * A watering draws the plot box anew (farm-scene-layers.tsx keys it by the
 * waterings, so its wet soil plays again), and the old box, gone from the
 * page, measures 0 by 0. Fitted to that, the camera stood about a kilometre
 * out of Harvest and the page showed the map's outside: a big flat wall
 * over the farm (#895). A box too small to fit to keeps the last fit.
 */

/** The page box the bed is fitted into, in canvas pixels. */
export interface FarmFrame {
	height: number;
	width: number;
	x: number;
	y: number;
}

/** A measured page box, as getBoundingClientRect gives it. */
export interface PageBox {
	height: number;
	left: number;
	top: number;
	width: number;
}

/** How much wider than the crate the plot box is drawn (planter.webp). */
export const BED_IN_PLOT = 0.94;

/** Fewer CSS px than this and the plot box is not laid out (gone from the
 * page, or hidden): nothing is fitted to it. */
export const LEAST_PLOT_PX = 8;

const DEG = Math.PI / 180;

/** The crate's box inside the plot box `box`, on the scene box `room`, or
 * null when either is not laid out. */
export function plotFrame(room: PageBox, box: PageBox): FarmFrame | null {
	if (
		!(
			box.width >= LEAST_PLOT_PX &&
			box.height >= LEAST_PLOT_PX &&
			room.width >= 1 &&
			room.height >= 1
		)
	) {
		return null;
	}
	const width = box.width * BED_IN_PLOT;
	return {
		height: box.height,
		width,
		x: box.left - room.left + (box.width - width) / 2,
		y: box.top - room.top,
	};
}

/** How far the camera stands so a bed `bedWidth` metres wide fills a plot
 * `plotWidth` px wide on a canvas `canvasHeight` px high, or null for a
 * plot too small to fit to. */
export function fitDistance(
	bedWidth: number,
	fov: number,
	canvasHeight: number,
	plotWidth: number
): number | null {
	if (!(plotWidth >= LEAST_PLOT_PX && canvasHeight >= 1)) {
		return null;
	}
	const tan = Math.tan((fov * DEG) / 2);
	return (bedWidth * canvasHeight) / (2 * tan * plotWidth);
}
