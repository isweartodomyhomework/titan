import { describe, expect, test } from "bun:test";
import {
	BED_IN_PLOT,
	fitDistance,
	LEAST_PLOT_PX,
	plotFrame,
} from "./farm-3d-frame";

const ROOM = { height: 640, left: 10, top: 20, width: 1200 };
const PLOT = { height: 220, left: 460, top: 300, width: 300 };
/** What getBoundingClientRect gives for a box gone from the page. */
const GONE = { height: 0, left: 0, top: 0, width: 0 };

describe("Titan Farm in 3D: fitting the bed onto the plot box", () => {
	test("the crate is fitted into the middle of the plot box", () => {
		const frame = plotFrame(ROOM, PLOT);
		const width = PLOT.width * BED_IN_PLOT;
		expect(frame).toEqual({
			height: PLOT.height,
			width,
			x: PLOT.left - ROOM.left + (PLOT.width - width) / 2,
			y: PLOT.top - ROOM.top,
		});
	});

	test("a plot box gone from the page after a watering is not fitted to (#895)", () => {
		expect(plotFrame(ROOM, GONE)).toBeNull();
		expect(plotFrame(ROOM, { ...PLOT, width: LEAST_PLOT_PX - 1 })).toBeNull();
		expect(plotFrame(ROOM, { ...PLOT, height: 2 })).toBeNull();
	});

	test("a scene not laid out is not fitted to", () => {
		expect(plotFrame(GONE, PLOT)).toBeNull();
	});

	test("the camera stands a few metres off for a real plot box", () => {
		const frame = plotFrame(ROOM, PLOT);
		const distance = fitDistance(1.5, 46, ROOM.height, frame?.width ?? 0);
		expect(distance).not.toBeNull();
		expect(distance ?? 0).toBeGreaterThan(1);
		expect(distance ?? 0).toBeLessThan(20);
	});

	test("the camera never flies out of the map for an empty box (#895)", () => {
		expect(fitDistance(1.5, 46, ROOM.height, 0)).toBeNull();
		expect(fitDistance(1.5, 46, ROOM.height, 1)).toBeNull();
		expect(fitDistance(1.5, 46, 0, 300)).toBeNull();
		expect(fitDistance(1.5, 46, ROOM.height, Number.NaN)).toBeNull();
	});

	test("watering at every stage keeps the camera's fit (#895)", () => {
		// Each watering swaps the plot box for a new one of the same size; the
		// old one, between the two, measures nothing.
		let distance = fitDistance(1.5, 46, ROOM.height, PLOT.width * BED_IN_PLOT);
		const first = distance;
		for (const box of [GONE, PLOT, GONE, PLOT, GONE, PLOT, GONE]) {
			const frame = plotFrame(ROOM, box);
			const next = frame && fitDistance(1.5, 46, ROOM.height, frame.width);
			distance = next ?? distance;
		}
		expect(distance).toBe(first);
	});
});
