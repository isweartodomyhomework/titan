import { describe, expect, test } from "bun:test";

import type { Vec3 } from "../src/camera";
import { CLASS_HEIGHTS } from "../src/classes";
import { type MercFrame, mercFrame } from "../src/merc-frame";

const FOV = 24;
const HEIGHT = 1.1;
/** Portrait (a podium slot), square, and wide canvases. */
const ASPECTS = [0.6, 0.75, 1, 16 / 9];
/** Bare hands up to a Heavy's minigun or a Sniper's rifle across. */
const WIDTHS = [0, 0.45, 0.8, 1.2, 1.6];
const REACHES = [0, 0.08, 0.15, 0.25];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
	const length = Math.hypot(...a);
	return [a[0] / length, a[1] / length, a[2] / length];
};

/** Where a point shows on the canvas, as three's perspective camera draws
 * it after lookAt: x and y from -1 (left, bottom) to 1 (right, top). */
function onCanvas(frame: MercFrame, aspect: number, point: Vec3) {
	const forward = unit(sub(frame.target, frame.position));
	const right = unit(cross(forward, [0, 1, 0]));
	const up = cross(right, forward);
	const at = sub(point, frame.position);
	const depth = dot(at, forward);
	const tall = Math.tan((FOV * Math.PI) / 360);
	return {
		x: dot(at, right) / depth / (tall * aspect),
		y: dot(at, up) / depth / tall,
	};
}

describe("mercFrame grounded", () => {
	test("the front of the floor under him is on the bottom edge, at every size", () => {
		for (const aspect of ASPECTS) {
			for (const width of WIDTHS) {
				for (const reach of REACHES) {
					const frame = mercFrame({
						aspect,
						fov: FOV,
						ground: { reach },
						height: HEIGHT,
						width,
					});
					expect(onCanvas(frame, aspect, [0, 0, reach]).y).toBeCloseTo(-1, 9);
				}
			}
		}
	});

	test("his feet stand just above the bottom edge, never below it", () => {
		for (const aspect of ASPECTS) {
			for (const width of WIDTHS) {
				const frame = mercFrame({
					aspect,
					fov: FOV,
					ground: { reach: 0.15 },
					height: HEIGHT,
					width,
				});
				const feet = onCanvas(frame, aspect, [0, 0, 0]).y;
				expect(feet).toBeGreaterThan(-1);
				// Within 4% of the canvas height of the edge.
				expect((feet + 1) / 2).toBeLessThan(0.04);
			}
		}
	});

	test("every class fits under the top edge and his weapon across", () => {
		for (const aspect of ASPECTS) {
			for (const width of WIDTHS) {
				const frame = mercFrame({
					aspect,
					fov: FOV,
					ground: { reach: 0.15 },
					height: HEIGHT,
					width,
				});
				for (const tall of Object.values(CLASS_HEIGHTS)) {
					expect(onCanvas(frame, aspect, [0, tall, 0]).y).toBeLessThan(0.9);
				}
				expect(onCanvas(frame, aspect, [width / 2, 0.5, 0]).x).toBeLessThan(1);
			}
		}
	});

	test("the camera looks level", () => {
		const frame = mercFrame({
			aspect: 0.75,
			fov: FOV,
			ground: { reach: 0.1 },
			height: HEIGHT,
			width: 1.2,
		});
		expect(frame.position[1]).toBe(frame.target[1]);
	});
});

describe("mercFrame loadout", () => {
	test("keeps the loadout's view: a touch above his middle, looking down", () => {
		const frame = mercFrame({ aspect: 1, fov: FOV, height: HEIGHT, width: 0 });
		expect(frame.position[1]).toBeCloseTo(HEIGHT * 0.55, 9);
		expect(frame.target).toEqual([0, HEIGHT * 0.5, 0]);
		const feet = onCanvas(frame, 1, [0, 0, 0]).y;
		expect(feet).toBeGreaterThan(-1);
		expect(onCanvas(frame, 1, [0, HEIGHT, 0]).y).toBeLessThan(1);
	});

	test("steps back for a wide weapon in a narrow canvas", () => {
		const bare = mercFrame({
			aspect: 0.75,
			fov: FOV,
			height: HEIGHT,
			width: 0,
		});
		const minigun = mercFrame({
			aspect: 0.75,
			fov: FOV,
			height: HEIGHT,
			width: 1.4,
		});
		expect(minigun.position[2]).toBeGreaterThan(bare.position[2]);
	});
});
