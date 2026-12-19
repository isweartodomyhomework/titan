// Runs in the browser for render-item-art.ts: loads the site's display font,
// draws each item named in ?items= and hands them back as WebP (the item
// picture) and PNG (for review), or an error message.
import { chatMegaphone } from "./chat-megaphone-scene.js";
import { contractBooster } from "./contract-booster-scene.js";
import { deflator } from "./deflator-scene.js";
import { dudNuke } from "./dud-nuke-scene.js";
import { goldenKey } from "./golden-key-scene.js";
import { horsemannEgg } from "./horsemann-egg-scene.js";
import { hotPotato } from "./hot-potato-scene.js";
import { renderItem } from "./item-art-stage.js";
import {
	legendEgg1,
	legendEgg2,
	legendEgg3,
	legendEgg4,
	legendEgg5,
	legendEgg6,
	legendEgg7,
} from "./legend-egg-scene.js";
import { mapBallot } from "./map-ballot-scene.js";
import { medalShower } from "./medal-shower-scene.js";
import { mvmCashPack } from "./mvm-cash-pack-scene.js";
import { mvmTourTicket } from "./mvm-tour-ticket-scene.js";
import { partyPack } from "./party-pack-scene.js";
import { partyPopper } from "./party-popper-scene.js";
import { pinata } from "./pinata-scene.js";
import { weatherMachine } from "./weather-machine-scene.js";

const items: Record<string, unknown> = {
	"chat-megaphone": chatMegaphone,
	"contract-booster": contractBooster,
	deflator,
	"dud-nuke": dudNuke,
	"golden-key": goldenKey,
	"horsemann-egg": horsemannEgg,
	"hot-potato": hotPotato,
	"legend-egg-1": legendEgg1,
	"legend-egg-2": legendEgg2,
	"legend-egg-3": legendEgg3,
	"legend-egg-4": legendEgg4,
	"legend-egg-5": legendEgg5,
	"legend-egg-6": legendEgg6,
	"legend-egg-7": legendEgg7,
	"map-ballot": mapBallot,
	"medal-shower": medalShower,
	"mvm-cash-pack": mvmCashPack,
	"mvm-tour-ticket": mvmTourTicket,
	"party-pack": partyPack,
	"party-popper": partyPopper,
	pinata,
	"weather-machine": weatherMachine,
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
