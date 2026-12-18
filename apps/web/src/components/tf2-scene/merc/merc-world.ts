/**
 * The 3D side of the merc scene: a TF2 map, a merc running round a ring on
 * it, the camera following, and his sprite trail behind him. It knows no
 * React; use-merc-world.ts drives it.
 */

import {
	createPlayStage,
	type PlayMerc,
	type PlayStage,
	type TeamId,
	type TfClass,
} from "@hype/tf-stage";
import type * as Three from "three";

import {
	cameraAt,
	groundAngles,
	groundAt,
	poseAt,
	RING,
	RUN_PLACE,
	runClip,
	runSpeed,
} from "./run-path";
import {
	createTrailState,
	hammerToMetres,
	hasTrail,
	spriteUrl,
	stepTrail,
	TRAIL,
	type TrailLook,
	type TrailState,
	trailRgb,
} from "./trail";
import { createTrailRibbon, type TrailRibbon } from "./trail-ribbon";

/** Spots round the ring whose ground is looked up once the map is in. */
const GROUND_SAMPLES = 24;
/** Ground further than this (metres) from the spot is a roof or a pit. */
const GROUND_REACH = 1.2;
/** The longest step one frame takes, so a stalled tab does not jump. */
const LONGEST_STEP = 0.1;
/** The still frame's steps through the trail's lifetime. */
const STILL_STEP = 1 / 60;
const FOV = 40;

export interface MercPick {
	cls: TfClass;
	team: TeamId;
}

export interface MercWorld {
	dispose: () => void;
	/** Moves him on by `dt` seconds and draws. */
	draw: (dt: number) => void;
	/** Draws one frame with a full trail laid out behind him. */
	layStill: () => void;
	resize: (width: number, height: number) => void;
	/** Swaps the merc; resolves once the new one is in. */
	setMerc: (pick: MercPick) => Promise<void>;
	/** Changes the trail's sprite and colour; resolves once its texture is
	 * in. The points already laid stay. */
	setTrail: (look: TrailLook) => Promise<void>;
}

function groundHeights(stage: PlayStage): number[] {
	const map = stage.liveMap();
	if (!map) {
		return [];
	}
	const { THREE } = stage;
	const caster = new THREE.Raycaster();
	const down = new THREE.Vector3(0, -1, 0);
	const from = new THREE.Vector3();
	const [cx, cz] = RING.centre;
	return groundAngles(GROUND_SAMPLES).map((angle) => {
		from.set(
			cx + RING.radius * Math.cos(angle),
			GROUND_REACH,
			cz + RING.radius * Math.sin(angle)
		);
		caster.set(from, down);
		caster.far = GROUND_REACH * 2;
		const [hit] = caster.intersectObject(map, true);
		return hit ? hit.point.y : 0;
	});
}

export async function createMercWorld(
	canvas: HTMLCanvasElement,
	start: { look: TrailLook; pick: MercPick },
	onProgress?: (done: number) => void
): Promise<MercWorld> {
	const stage = await createPlayStage(canvas, { fov: FOV });
	const { THREE } = stage;
	let merc: PlayMerc | null = null;
	let ribbon: TrailRibbon | null = null;
	const textures = new Map<number, Promise<Three.Texture>>();
	let disposed = false;
	try {
		const problem = await stage.showMap(RUN_PLACE, [0, 0, 0], onProgress);
		if (problem) {
			throw new Error(problem);
		}
	} catch (error) {
		stage.dispose();
		throw error;
	}
	const heights = groundHeights(stage);
	const [cx, cz] = RING.centre;
	stage.relight([cx, groundAt(heights, 0), cz]);
	ribbon = createTrailRibbon(THREE);
	stage.scene.add(ribbon.mesh);

	let { pick } = start;
	let speed = runSpeed(pick.cls);
	let distance = 0;
	let now = 0;
	let trail: TrailState = createTrailState();
	let mercToken = 0;
	let wanted = "";
	let lookToken = 0;
	const rise = hammerToMetres(TRAIL.rise);

	function texture(type: 1 | 2 | 3): Promise<Three.Texture> {
		let loading = textures.get(type);
		if (!loading) {
			loading = new THREE.TextureLoader()
				.loadAsync(spriteUrl(type))
				.then((made) => {
					made.colorSpace = THREE.SRGBColorSpace;
					// The sprites carry no clamp flag, so they wrap as in game.
					made.wrapS = THREE.RepeatWrapping;
					made.wrapT = THREE.RepeatWrapping;
					made.needsUpdate = true;
					return made;
				});
			textures.set(type, loading);
		}
		return loading;
	}

	/** Moves the merc, camera and trail to where he is now. */
	function place() {
		const pose = poseAt(distance);
		const ground = groundAt(heights, pose.angle);
		if (merc) {
			merc.group.position.set(pose.x, ground, pose.z);
			merc.group.rotation.y = pose.heading;
		}
		const view = cameraAt(pose, groundAt(heights, 0));
		stage.camera.position.set(...view.position);
		stage.camera.lookAt(...view.target);
		const head = [pose.x, ground + rise, pose.z] as const;
		stepTrail(trail, head, now);
		ribbon?.update(trail.points, head, now, stage.camera.position);
	}

	function advance(dt: number) {
		distance += speed * dt;
		now += dt;
		place();
	}

	async function setMerc(next: MercPick) {
		const key = `${next.cls}:${next.team}`;
		if (key === wanted) {
			return;
		}
		wanted = key;
		mercToken += 1;
		const mine = mercToken;
		const made = await stage
			.merc({ clip: runClip(next.cls), cls: next.cls, team: next.team })
			.catch((error: unknown) => {
				wanted = "";
				throw error;
			});
		if (disposed || mine !== mercToken) {
			made.dispose();
			return;
		}
		merc?.dispose();
		merc = made;
		pick = next;
		speed = runSpeed(pick.cls);
		place();
	}

	async function setTrail(look: TrailLook) {
		lookToken += 1;
		const mine = lookToken;
		const rgb = trailRgb(look.color);
		if (!hasTrail(look.type)) {
			ribbon?.setLook(null, rgb);
			return;
		}
		const map = await texture(look.type);
		if (disposed || mine !== lookToken) {
			return;
		}
		ribbon?.setLook(map, rgb);
	}

	await Promise.all([setMerc(pick), setTrail(start.look)]);

	return {
		dispose() {
			disposed = true;
			merc?.dispose();
			ribbon?.dispose();
			for (const loading of textures.values()) {
				loading.then((made) => made.dispose()).catch(() => undefined);
			}
			stage.dispose();
		},
		draw(dt) {
			const step = Math.min(Math.max(dt, 0), LONGEST_STEP);
			advance(step);
			stage.frame(step);
		},
		layStill() {
			trail = createTrailState();
			const steps = Math.ceil(TRAIL.lifetime / STILL_STEP);
			for (let i = 0; i < steps; i += 1) {
				advance(STILL_STEP);
			}
			stage.frame(0);
		},
		resize: stage.resize,
		setMerc,
		setTrail,
	};
}
