// Where the one-merc stage's camera stands. Far enough back that the
// tallest class fits (and a Heavy's minigun or a Sniper's rifle in a narrow
// canvas), then one of two framings:
// - the loadout's: the camera a little over his middle, looking down a
//   touch, so his feet sit some way above the bottom of the canvas;
// - grounded: a level camera at the height that puts the front of the floor
//   under him (his feet and the shadow round them) on the bottom edge of the
//   canvas. The stage stands every merc with his lowest point on the floor
//   (merc-build.ts), so a page that stands the canvas on something (a
//   podium block) has his feet on it, whatever his class, pose, weapon or
//   the canvas size.
// Plain numbers, no three.js.

import type { Vec3 } from "./camera";

export interface MercFrameInput {
	/** The canvas's width over its height. */
	aspect: number;
	/** Vertical field of view, in degrees. */
	fov: number;
	/**
	 * Grounded framing: how far the floor under him reaches toward the
	 * camera from the point under his hips (his feet and his shadow), in
	 * world units. Left out: the loadout's framing.
	 */
	ground?: { reach: number };
	/** The height the view holds: the tallest class with room over his hat. */
	height: number;
	/** How wide he reaches across (his weapon); 0 before he is in. */
	width: number;
}

export interface MercFrame {
	position: Vec3;
	target: Vec3;
}

export function mercFrame({
	aspect,
	fov,
	ground,
	height,
	width,
}: MercFrameInput): MercFrame {
	const tall = Math.tan((fov * Math.PI) / 360);
	let distance = (height * 0.62) / tall;
	if (width > 0 && aspect > 0) {
		// Wide enough for his weapon, with a little room either side.
		distance = Math.max(
			distance,
			(width * 0.5) / (tall * aspect) + width * 0.3
		);
	}
	if (!ground) {
		return {
			position: [0, height * 0.55, distance],
			target: [0, height * 0.5, 0],
		};
	}
	// Looking level, a floor point `reach` nearer than him shows `eye` below
	// the middle at that depth, which is the bottom edge when
	// eye = (distance - reach) * tan(fov / 2).
	const reach = Math.min(Math.max(ground.reach, 0), distance * 0.5);
	const eye = (distance - reach) * tall;
	return { position: [0, eye, distance], target: [0, eye, 0] };
}
