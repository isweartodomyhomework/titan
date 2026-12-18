// Runs in the browser for render-juggernaut-disc.ts: draws the Juggernaut
// Disc and hands it back as WebP (the item picture) and PNG (for review).
import { renderDisc } from "./juggernaut-disc-scene.js";

const still = renderDisc(512);
(window as unknown as { discPictures: Record<string, string> }).discPictures = {
	"juggernaut-disc.png": still.toDataURL("image/png"),
	"juggernaut-disc.webp": still.toDataURL("image/webp", 0.9),
};
