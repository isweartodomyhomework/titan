/**
 * Titan Farm in 3D: the bed and its crop. The bed is TF2's crate scaled to
 * its width with TF2 soil in its tray and a soft shadow under it; the crop
 * is farm-3d-spec.ts's pieces for a crop and a stage, standing on the soil.
 */

import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";
import { softShadow } from "./farm-3d-fx";
import { disposeClone, type FarmModels } from "./farm-3d-models";
import { cropPieces, FARM_BED, FARM_CROP_SCALE } from "./farm-3d-spec";
import type { FarmStage } from "./farm-art-crops";

/** The soil's own colour and when wet. */
const SOIL = 0xff_ff_ff;
const SOIL_WET = 0x6e_5a_50;

export interface FarmBed {
	dispose: () => void;
	/** The crate's height, metres. */
	height: number;
	/** The soil's height in the tray, metres. */
	soilY: number;
	/** Darkens the soil, 0 dry to 1 soaked. */
	wet: (amount: number) => void;
}

/** The bed: the crate, scaled to its width, with TF2 soil in its tray. */
export async function createFarmBed(
	kit: StageKit,
	models: FarmModels,
	options: { farm: Three.Group; soil: string }
): Promise<FarmBed> {
	const { THREE } = kit;
	const { farm } = options;
	const bedGltf = await models.model(FARM_BED.model);
	const crate = kit.cloneSkinned(bedGltf.scene);
	const crateBox = new THREE.Box3().setFromObject(crate);
	const crateSize = crateBox.getSize(new THREE.Vector3());
	const crateTurn = new THREE.Group();
	crateTurn.add(crate);
	if (crateSize.z > crateSize.x) {
		crateTurn.rotation.y = Math.PI / 2;
	}
	crateTurn.updateMatrixWorld(true);
	const turnedBox = new THREE.Box3().setFromObject(crateTurn);
	const turnedSize = turnedBox.getSize(new THREE.Vector3());
	const bedScale = FARM_BED.width / turnedSize.x;
	const bed = new THREE.Group();
	const mid = turnedBox.getCenter(new THREE.Vector3());
	crateTurn.position.set(-mid.x, -turnedBox.min.y, -mid.z);
	bed.add(crateTurn);
	bed.scale.setScalar(bedScale);
	farm.add(bed);
	const bedHeight = turnedSize.y * bedScale;
	const bedDepth = turnedSize.z * bedScale;
	const soilY = bedHeight * 0.82;

	const soilTexture = await new THREE.TextureLoader().loadAsync(options.soil);
	soilTexture.colorSpace = THREE.SRGBColorSpace;
	soilTexture.wrapS = THREE.RepeatWrapping;
	soilTexture.wrapT = THREE.RepeatWrapping;
	soilTexture.repeat.set(1.6, 0.6);
	const soilMaterial = new THREE.MeshStandardMaterial({
		color: SOIL,
		map: soilTexture,
		roughness: 1,
	});
	const soilWet = new THREE.Color(SOIL_WET);
	const soil = new THREE.Mesh(
		new THREE.PlaneGeometry(FARM_BED.width * 0.9, bedDepth * 0.8),
		soilMaterial
	);
	soil.rotation.x = -Math.PI / 2;
	soil.position.y = soilY;
	soil.receiveShadow = true;
	farm.add(soil);

	// A soft shadow under the bed: the map's light is baked, so nothing new
	// standing in it casts one on its floor.
	const shade = new THREE.Mesh(
		new THREE.PlaneGeometry(FARM_BED.width * 1.5, bedDepth * 2),
		new THREE.MeshBasicMaterial({
			depthWrite: false,
			map: softShadow(THREE),
			transparent: true,
		})
	);
	shade.rotation.x = -Math.PI / 2;
	shade.position.y = 0.012;
	shade.renderOrder = 1;
	farm.add(shade);

	return {
		dispose() {
			soilTexture.dispose();
			soilMaterial.dispose();
			soil.geometry.dispose();
			shade.geometry.dispose();
			shade.material.map?.dispose();
			shade.material.dispose();
		},
		height: bedHeight,
		soilY,
		wet(amount) {
			soilMaterial.color.setHex(SOIL).lerp(soilWet, amount);
		},
	};
}

export interface FarmCrop {
	/** The crop's pieces, swayed and lifted from the foot. */
	body: Three.Group;
	/** The crop's foot on the soil, scaled for a pop or a drink. */
	root: Three.Group;
	/** Shows this crop at this stage, or none; a later call wins. */
	set: (id: string | null, stage: FarmStage) => Promise<void>;
}

/** The crop, on the soil. */
export function createFarmCrop(
	kit: StageKit,
	models: FarmModels,
	options: { farm: Three.Group; soilY: number }
): FarmCrop {
	const { THREE } = kit;
	const root = new THREE.Group();
	root.position.y = options.soilY;
	options.farm.add(root);
	const body = new THREE.Group();
	body.scale.setScalar(FARM_CROP_SCALE);
	root.add(body);
	let cropKey = "";
	let cropToken = 0;

	async function set(id: string | null, stage: FarmStage) {
		const key = id ? `${id}:${stage}` : "";
		if (key === cropKey) {
			return;
		}
		cropKey = key;
		cropToken += 1;
		const mine = cropToken;
		const parts = id
			? await Promise.all(
					cropPieces(id, stage).map((spec) => models.piece(spec))
				)
			: [];
		if (mine !== cropToken) {
			for (const part of parts) {
				disposeClone(part);
			}
			return;
		}
		for (const old of [...body.children]) {
			body.remove(old);
			disposeClone(old);
		}
		for (const part of parts) {
			body.add(part);
		}
	}

	return { body, root, set };
}
