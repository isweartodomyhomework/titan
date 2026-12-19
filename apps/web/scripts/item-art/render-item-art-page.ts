// Runs in the browser for render-item-art.ts: loads the site's display font,
// draws each item named in ?items= and hands them back as WebP (the item
// picture) and PNG (for review), or an error message.
import { goldenKey } from "./golden-key-scene.js";
import { horsemannEgg } from "./horsemann-egg-scene.js";
import { renderItem } from "./item-art-stage.js";
import { mapBallot } from "./map-ballot-scene.js";
import { partyPopper } from "./party-popper-scene.js";

const items: Record<string, unknown> = {
	"golden-key": goldenKey,
	"horsemann-egg": horsemannEgg,
	"map-ballot": mapBallot,
	"party-popper": partyPopper,
};
const result = window as unknown as {
	itemError?: string;
	itemPictures?: Record<string, string>;
};
try {
	const font = new FontFace("ItemDisplay", "url(/display.ttf)");
	document.fonts.add(await font.load());
	const wanted = (
		new URLSearchParams(location.search).get("items") ??
		Object.keys(items).join()
	).split(",");
	const pictures: Record<string, string> = {};
	for (const name of wanted) {
		if (!items[name]) {
			throw new Error(`unknown item ${name}`);
		}
		const still = renderItem(512, "ItemDisplay", items[name]);
		pictures[`${name}.png`] = still.toDataURL("image/png");
		pictures[`${name}.webp`] = still.toDataURL("image/webp", 0.9);
	}
	result.itemPictures = pictures;
} catch (e) {
	result.itemError = String((e as Error).stack ?? e);
}
