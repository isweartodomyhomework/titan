// The MvM Cash Pack (titan#1074, #1130): the real Mann vs. Machine cash
// pickup, models/items/currencypack_large.mdl, as titan.tf serves it
// converted to glTF with its own texture (tools/tf-assets). load() fetches
// it through render-item-art.ts (/remote/<host>/<path>); the shared item
// stage (item-art-stage.js) lights and frames it like the other items.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const MODEL = "/remote/titan.tf/assets/tf/models/items/currencypack_large.glb";

let model = null;

export const mvmCashPack = {
	build() {
		if (!model) {
			throw new Error("mvm-cash-pack: load() first");
		}
		return model;
	},
	fit: 0.84,
	glow: [120, 230, 110],
	async load() {
		const gltf = await new GLTFLoader().loadAsync(MODEL);
		model = gltf.scene;
		// The pickup is a skinned mesh: never cull it on stale bounds.
		model.traverse((o) => {
			o.frustumCulled = false;
		});
	},
	pose: { x: 0.5, y: -0.5, z: 0.08 },
};
