/**
 * Where Scene B's merc runs and where the camera stands, with no three.js
 * in here. The place is the RED yard of Harvest (koth_harvest_final), stood
 * at the stage's origin: the merc runs round a ring on the open grass
 * between the barns, and the camera stands down the lane, turning to keep
 * him and the trail behind him in frame. The ring and the camera were fitted
 * to the map's own ground (rays cast through its triangles), so neither
 * runs into a barn, and the camera's view of the ring is clear.
 * Stage space: metres, y up.
 */

import type { TfClass } from "@hype/tf-stage";

import { hammerToMetres } from "./trail";

/** The map and its spot the stage is stood on. */
export const RUN_PLACE = {
	id: "koth_harvest_final",
	spot: "red-yard",
} as const;

/** The ring he runs round, on the ground (x, z). */
export const RING = { centre: [-6.5, 3.2], radius: 3.2 } as const;

/** Where the camera stands (x, y, z), and how far it leans towards him. */
const CAMERA_BASE = [-11.6, 1.9, -4.2] as const;
const CAMERA_LEAN = 0.2;
/** How far from the ring's middle towards him the camera looks (0 to 1). */
const LOOK_SHARE = 0.55;
/** The height the camera looks at, over the ground. */
const LOOK_UP = 0.8;

/** Each class's top running speed in TF2, Hammer units a second. */
export const CLASS_SPEED: Readonly<Record<TfClass, number>> = {
	demoman: 280,
	engineer: 300,
	heavy: 230,
	medic: 320,
	pyro: 300,
	scout: 400,
	sniper: 300,
	soldier: 240,
	spy: 320,
};

/** Metres a second. */
export function runSpeed(cls: TfClass): number {
	return hammerToMetres(CLASS_SPEED[cls]);
}

/** The run clip in his hands' weapon slot: Spy has no primary, so he runs
 * with his revolver (spy_animations.mdl has no run_primary). */
export function runClip(cls: TfClass): string {
	return cls === "spy" ? "run_secondary" : "run_primary";
}

export interface RunPose {
	/** Radians round the ring. */
	angle: number;
	/** The way he faces, as the group's rotation about y. */
	heading: number;
	x: number;
	z: number;
}

const TURN = Math.PI * 2;

/** Where he is after running `distance` metres round the ring. */
export function poseAt(distance: number): RunPose {
	const { centre, radius } = RING;
	const angle = (((distance / radius) % TURN) + TURN) % TURN;
	const x = centre[0] + radius * Math.cos(angle);
	const z = centre[1] + radius * Math.sin(angle);
	// Round the ring with the angle: the way ahead is (-sin, cos).
	const heading = Math.atan2(-Math.sin(angle), Math.cos(angle));
	return { angle, heading, x, z };
}

export interface CameraPlace {
	position: [number, number, number];
	target: [number, number, number];
}

/** The camera for him at `pose`, with the ground `y` under him. */
export function cameraAt(pose: RunPose, y: number): CameraPlace {
	const [cx, cz] = RING.centre;
	const dx = pose.x - cx;
	const dz = pose.z - cz;
	return {
		position: [
			CAMERA_BASE[0] + dx * CAMERA_LEAN,
			CAMERA_BASE[1] + y,
			CAMERA_BASE[2] + dz * CAMERA_LEAN,
		],
		target: [cx + dx * LOOK_SHARE, y + LOOK_UP, cz + dz * LOOK_SHARE],
	};
}

/** The angles round the ring the ground is looked up at. */
export function groundAngles(count: number): number[] {
	return Array.from({ length: count }, (_, index) => (TURN * index) / count);
}

/** The ground's height at `angle`, between the heights looked up at
 * `groundAngles(heights.length)`. */
export function groundAt(heights: readonly number[], angle: number): number {
	const count = heights.length;
	if (count === 0) {
		return 0;
	}
	const at = ((((angle / TURN) * count) % count) + count) % count;
	const low = Math.floor(at);
	const part = at - low;
	const a = heights[low] as number;
	const b = heights[(low + 1) % count] as number;
	return a + (b - a) * part;
}
