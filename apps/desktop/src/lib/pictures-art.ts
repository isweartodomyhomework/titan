// We Are Titan's card shows real community pictures instead of an icon: the
// ones the Home page bundles from the website's reel (home-assets.ts). Kept
// apart from pack-art.ts, which unit tests load without Vite.
import { SCENES } from "./home-assets";
import type { Art } from "./pack-art";
import { packArt } from "./pack-art";

export const WE_ARE_TITAN = "weare-titan";
/** As many as fit under the details dialog's main picture. */
const MAX_SHOTS = 6;

const shots = SCENES.slice(0, MAX_SHOTS).map((scene) => scene.src);
const weAreTitan: Art | null =
	shots[0] === undefined ? null : { cover: shots[0], shots };

/** The pack's pictures: We Are Titan's own, else its bundled art. */
export const cardArt = (key: string): Art | null =>
	key === WE_ARE_TITAN ? weAreTitan : packArt(key);
