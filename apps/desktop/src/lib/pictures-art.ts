// We Are Titan's card shows real community pictures instead of an icon: the
// ones the Home page bundles from the website's reel (home-assets.ts). Kept
// apart from pack-art.ts, which unit tests load without Vite.
import { SCENES } from "./home-assets";
import { MODS } from "./mods";
import type { Art } from "./pack-art";
import { packArt } from "./pack-art";

export const WE_ARE_TITAN = "weare-titan";
/** The pack's page shows this many, the first across its full width. */
const MAX_SHOTS = 5;

const [cover, ...rest] = SCENES.map((scene) => scene.src);
const weAreTitan: Art | null =
	cover === undefined
		? null
		: { cover, logo: "/packs/images.webp", shots: rest.slice(0, MAX_SHOTS) };

/** The pack's pictures: We Are Titan's or the mod's own, else bundled art. */
export const cardArt = (key: string): Art | null =>
	key === WE_ARE_TITAN ? weAreTitan : (MODS[key]?.art ?? packArt(key));
