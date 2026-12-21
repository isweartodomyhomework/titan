import { describe, expect, test } from "bun:test";
import {
	AnimationClip,
	Bone,
	QuaternionKeyframeTrack,
	VectorKeyframeTrack,
} from "three";
import { borrowClips, dropFlyaways, MAX_STRETCH } from "./engine-clip";

/** A pelvis with a dog tag hanging 2.7 units below it, like the Scout. */
function rig() {
	const pelvis = new Bone();
	pelvis.name = "bip_pelvis";
	pelvis.position.set(0, 47.3, -1.6);
	const tag = new Bone();
	tag.name = "bip_dogtag_1";
	tag.position.set(0, -2.7, 0);
	pelvis.add(tag);
	return pelvis;
}

const names = (clip: AnimationClip) => clip.tracks.map((t) => t.name);

describe("dropFlyaways (#454)", () => {
	test("drops a move that throws a bone hundreds of units away", () => {
		const clip = new AnimationClip("idle", 1, [
			new VectorKeyframeTrack(
				"bip_pelvis.position",
				[0, 1],
				[-1.6, 5.2, 47, -8.4, -4.4, 45.5]
			),
			new VectorKeyframeTrack(
				"bip_dogtag_1.position",
				[0, 1],
				[0, -314.8, -397.3, 0, -314.8, -397.3]
			),
			new QuaternionKeyframeTrack(
				"bip_dogtag_1.quaternion",
				[0, 1],
				[0, 0, 0, 1, 0, 0, 0, 1]
			),
		]);
		dropFlyaways(clip, rig());
		expect(names(clip)).toEqual([
			"bip_pelvis.position",
			"bip_dogtag_1.quaternion",
		]);
	});

	test("keeps a real move, such as a prop handed from hip to hand", () => {
		const clip = new AnimationClip("proud", 1, [
			new VectorKeyframeTrack(
				"bip_dogtag_1.position",
				[0, 1],
				[0, -2.7, 0, 0, 30, 10]
			),
		]);
		dropFlyaways(clip, rig());
		expect(names(clip)).toEqual(["bip_dogtag_1.position"]);
		expect(MAX_STRETCH).toBeGreaterThan(36);
		expect(MAX_STRETCH).toBeLessThan(500);
	});

	test("leaves tracks of bones the model does not have", () => {
		const clip = new AnimationClip("idle", 1, [
			new VectorKeyframeTrack("prp_hat.position", [0], [900, 0, 0]),
		]);
		dropFlyaways(clip, rig());
		expect(names(clip)).toEqual(["prp_hat.position"]);
	});
});

/** A model's root, hips and one arm bone, hips at `hips` units up. */
function body(hips: number, extra?: string) {
	const root = new Bone();
	root.name = "source_root";
	const pelvis = new Bone();
	pelvis.name = "bip_pelvis";
	pelvis.position.set(0, hips, -1);
	const arm = new Bone();
	arm.name = "bip_upperArm_L";
	arm.position.set(6, 20, 0);
	root.add(pelvis);
	pelvis.add(arm);
	if (extra) {
		const more = new Bone();
		more.name = extra;
		pelvis.add(more);
	}
	return root;
}

describe("borrowClips (#778)", () => {
	const idle = new AnimationClip("idle", 2, [
		new QuaternionKeyframeTrack("source_root.quaternion", [0], [0, 0, 0, 1]),
		new VectorKeyframeTrack(
			"bip_pelvis.position",
			[0, 2],
			[0, 47, -1, 0, 46, -1]
		),
		new QuaternionKeyframeTrack(
			"bip_pelvis.quaternion",
			[0],
			[0, 0.1, 0, 0.995]
		),
		new VectorKeyframeTrack("bip_upperArm_L.position", [0], [9, 25, 0]),
		new QuaternionKeyframeTrack(
			"bip_upperArm_L.quaternion",
			[0],
			[0.2, 0, 0, 0.98]
		),
		new QuaternionKeyframeTrack("bip_hat.quaternion", [0], [0, 0, 0, 1]),
	]);

	test("keeps the class's turns, its own build and the hips' sway at its own height", () => {
		const [clip] = borrowClips([idle], body(47), body(70));
		expect(clip?.name).toBe("idle");
		expect(clip?.duration).toBe(2);
		expect(clip?.tracks.map((t) => t.name)).toEqual([
			"source_root.quaternion",
			"bip_pelvis.position",
			"bip_pelvis.quaternion",
			"bip_upperArm_L.quaternion",
		]);
		const hips = clip?.tracks[1]?.values;
		expect(Array.from(hips ?? [])).toEqual([0, 70, -1, 0, 69, -1]);
	});

	test("leaves the class's own clip as it was", () => {
		borrowClips([idle], body(47), body(70));
		expect(Array.from(idle.tracks[1]?.values ?? [])).toEqual([
			0, 47, -1, 0, 46, -1,
		]);
	});

	test("bones the class lacks keep their rest pose", () => {
		const [clip] = borrowClips([idle], body(47), body(47, "bip_tail"));
		expect(clip?.tracks.some((t) => t.name.startsWith("bip_tail"))).toBe(false);
	});
});
