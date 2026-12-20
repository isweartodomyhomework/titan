// Runs in the browser for render-coin.ts: draws the currency pictures and
// the faces of the coinflip coin from the same scene the live coins use and
// hands them back as WebP data URLs.
import {
	CoinStage,
	FLIP,
	KINDS,
	renderFace,
	renderSpinStrip,
	renderStill,
} from "../../src/components/core/coin/coin-scene.js";

/** Size of a face picture of the coinflip coin (coin.test.ts checks it). */
const FACE_PX = 384;

const stage = new CoinStage({ mapSize: 1024 });
const pictures: Record<string, string> = {};
for (const kind of KINDS) {
	stage.use(kind);
	pictures[`${kind}-96.webp`] = renderStill(stage, 96).toDataURL(
		"image/webp",
		0.92
	);
	pictures[`${kind}-spin-64.webp`] = renderSpinStrip(stage, 64, 36).toDataURL(
		"image/webp",
		0.9
	);
	pictures[`${kind}.webp`] = renderStill(stage, 512).toDataURL(
		"image/webp",
		0.9
	);
}
stage.use(FLIP);
for (const team of ["red", "blu"] as const) {
	pictures[`flip-${team}.webp`] = renderFace(stage, FACE_PX, team).toDataURL(
		"image/webp",
		0.92
	);
}
stage.dispose();
(window as unknown as { coinPictures: Record<string, string> }).coinPictures =
	pictures;
