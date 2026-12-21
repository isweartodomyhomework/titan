// Runs in the browser for render-juggernaut-disc.ts: draws the Juggernaut
// Disc and hands it back as WebP (the item picture and its 256px shop tile
// copy) and PNG (for review).
import { itemStills } from "./item-art-stills";
import { renderDisc } from "./juggernaut-disc-scene.js";

(window as unknown as { discPictures: Record<string, string> }).discPictures =
	itemStills("juggernaut-disc", renderDisc(512));
