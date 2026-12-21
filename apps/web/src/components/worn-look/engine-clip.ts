// Cleans a class model's baked animation before it plays (engine.ts), and
// lends a class's animations to a `!skins` model (borrowClips).
//
// The conversion of a few class animations moves a bone hundreds of units
// from its parent: the Scout's idle loop throws both dog tags 500 to 660
// units (13 to 17 m) away. The figure then "reaches" that far, the camera
// backs off to fit it, and the Scout stands a few pixels tall in the corner
// of its frame (titantf/titan#454). A bone's distance from its parent is its
// length, which a real animation hardly changes; such a move is dropped and
// the bone keeps its rest place.

import { AnimationClip, type Object3D, PropertyBinding } from "three";

/**
 * How far past its rest length (model units, about an inch each) a bone may
 * move. Real moves stay under 36 (a prop handed from hip to hand); the broken
 * ones go past 500.
 */
export const MAX_STRETCH = 100;

const lengthAt = (values: ArrayLike<number>, i: number) =>
	Math.hypot(values[i] ?? 0, values[i + 1] ?? 0, values[i + 2] ?? 0);

/** The longest a move track makes its bone, in model units. */
function farthest(values: ArrayLike<number>): number {
	let far = 0;
	for (let i = 0; i + 2 < values.length; i += 3) {
		far = Math.max(far, lengthAt(values, i));
	}
	return far;
}

/**
 * Drops the move (position) tracks of `clip` that stretch a bone of `root`
 * more than MAX_STRETCH past its rest length. Changes `clip` in place (a
 * second call finds nothing) and returns it.
 */
export function dropFlyaways(
	clip: AnimationClip,
	root: Object3D
): AnimationClip {
	clip.tracks = clip.tracks.filter((track) => {
		const { nodeName, propertyName } = PropertyBinding.parseTrackName(
			track.name
		);
		if (propertyName !== "position") {
			return true;
		}
		const bone = root.getObjectByName(nodeName);
		if (!bone) {
			return true;
		}
		return farthest(track.values) <= bone.position.length() + MAX_STRETCH;
	});
	return clip;
}

/** Bones whose move tracks a borrowed clip keeps: the figure's root and hips. */
const MOVED = new Set(["source_root", "bip_pelvis"]);

/**
 * The clips of a class model (`from`) for another model with the same bone
 * names (`to`), as TF2 plays the class's animations on a `!skins` model
 * (m_bUseClassAnimations). Turns carry over as they are. Of the moves only
 * the root's and the hips' do, shifted by how far the two models' rest
 * places differ, so the figure sways like the class but keeps its own build
 * and stands on its own feet. Bones the class lacks keep their rest pose.
 */
export function borrowClips(
	clips: AnimationClip[],
	from: Object3D,
	to: Object3D
): AnimationClip[] {
	return clips.map((clip) => {
		const tracks = clip.tracks.flatMap((track) => {
			const { nodeName, propertyName } = PropertyBinding.parseTrackName(
				track.name
			);
			const bone = to.getObjectByName(nodeName);
			if (!bone) {
				return [];
			}
			if (propertyName === "quaternion") {
				return [track.clone()];
			}
			const rest = from.getObjectByName(nodeName);
			if (propertyName !== "position" || !MOVED.has(nodeName) || !rest) {
				return [];
			}
			const moved = track.clone();
			const shift = bone.position.clone().sub(rest.position);
			for (let i = 0; i + 2 < moved.values.length; i += 3) {
				moved.values[i] = (moved.values[i] ?? 0) + shift.x;
				moved.values[i + 1] = (moved.values[i + 1] ?? 0) + shift.y;
				moved.values[i + 2] = (moved.values[i + 2] ?? 0) + shift.z;
			}
			return [moved];
		});
		return new AnimationClip(clip.name, clip.duration, tracks);
	});
}
