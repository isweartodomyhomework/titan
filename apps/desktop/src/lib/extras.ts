// HUDs, mods and Titan art from the titan.tf downloads page
// (apps/web/src/components/downloads/catalogue.ts). They are not Titan packs:
// each opens its own page or download in the browser.
import { type Art, artIn } from "./pack-art";
import type { Team } from "./pack-look";

export interface Extra {
	art: Art;
	/** Who made it, when it isn't Titan. */
	by?: string;
	description: string;
	id: string;
	kind: "mods" | "pictures";
	/** The first one is what the card's button opens. */
	links: [label: string, url: string][];
	/** The short line on the card. */
	meta: string;
	name: string;
	released?: string;
	team: Team;
	/** What to do with the download. */
	use: string;
	/** The card button's word. */
	verb: "Download" | "Open";
}

const CUSTOM =
	"Close TF2, then unpack it into TF2's custom folder (tf/custom). Custom folder in the sidebar opens it.";
const CUSTOM_VPK =
	"Close TF2, then put it in TF2's custom folder (tf/custom). Custom folder in the sidebar opens it.";

export const EXTRAS: Extra[] = [
	{
		art: artIn("/extras/mvm-hud", 3),
		by: "kamuixmod",
		description:
			"The upgrade HUD to use on Machine Attacks now. It has room for the long upgrade lists of the newer maps and comes in two looks: classic TF2 and Machine Attacks.",
		id: "mvm-hud",
		kind: "mods",
		links: [["GameBanana", "https://gamebanana.com/mods/425789"]],
		meta: "Machine Attacks · by kamuixmod",
		name: "Enhanced MvM Upgrade HUD",
		released: "4 Feb 2023",
		team: "blu",
		use: CUSTOM,
		verb: "Download",
	},
	{
		art: artIn("/extras/premium-hud", 3, "/packs/upgrades.webp"),
		description:
			'The older "Blue Moon Update" HUD for Machine Attacks premium upgrades. Keep it only for older maps.',
		id: "premium-hud",
		kind: "mods",
		links: [["GameBanana", "https://gamebanana.com/dl/377913"]],
		meta: "Machine Attacks · older maps",
		name: "Premium Upgrades HUD",
		released: "30 Mar 2018",
		team: "blu",
		use: CUSTOM,
		verb: "Download",
	},
	{
		art: artIn("/extras/mysthud", 2, "/packs/hud.webp"),
		description: "A clean, minimal TF2 HUD.",
		id: "mysthud",
		kind: "mods",
		links: [
			["Download", "https://github.com/my3t/mysthud2/archive/master.zip"],
			["Website", "https://mysthud2.titan.tf"],
		],
		meta: "HUD · clean and minimal",
		name: "mysthud2",
		team: "brand",
		use: CUSTOM,
		verb: "Download",
	},
	{
		art: artIn("/extras/particles", 3, "/packs/particles.webp"),
		description:
			"Reduces particle effects in Machine Attacks for better performance.",
		id: "particles",
		kind: "mods",
		links: [["GameBanana", "https://gamebanana.com/mods/395747"]],
		meta: "Machine Attacks · better performance",
		name: "Particle Reduction Mod",
		released: "13 Aug 2022",
		team: "red",
		use: CUSTOM,
		verb: "Download",
	},
	{
		art: artIn("/extras/main-menu", 4, "/packs/menu.webp"),
		by: "Sarah, ported by myst",
		description:
			"Swaps TF2's four main menu backgrounds (2Fort, Gravel Pit, Upward and Mann vs. Machine) for Titan scenes made in SFM. Custom HUDs with their own main menu hide them.",
		id: "main-menu",
		kind: "mods",
		links: [
			[
				"Download",
				"https://drive.google.com/file/d/1gx81F3pKmX5dtjvTXm2cd3s6N3PFL02e/view?usp=sharing",
			],
		],
		meta: "Mod · 4 Titan scenes",
		name: "Main Menu Backgrounds",
		released: "29 Aug 2021",
		team: "red",
		use: CUSTOM_VPK,
		verb: "Download",
	},
	{
		art: { ...artIn("/extras/spray", 0, "/packs/spray.webp"), fit: true },
		description:
			"A QR code on a Titan blue tile, with the Titan sword in the middle. It opens titan.tf.",
		id: "spray",
		kind: "mods",
		links: [
			["Download", "https://titan.tf/downloads/sprays/titan-qr.vtf"],
			["Picture", "https://titan.tf/downloads/sprays/titan-qr.png"],
		],
		meta: "Spray · opens titan.tf",
		name: "Titan QR spray",
		team: "brand",
		use: "In TF2, open Options, Multiplayer, Import spray and pick the file.",
		verb: "Download",
	},
	{
		art: artIn("/extras/image-pack", 4, "/packs/images.webp"),
		description:
			"Every picture from the We Are Titan site: about 3,600 screenshots of titan players, maps and moments.",
		id: "image-pack",
		kind: "pictures",
		links: [
			[
				"Download",
				"https://drive.google.com/file/d/13XwcXRZdN0ZhZaaQZH5eJNUGXADBXzB3/view?usp=sharing",
			],
		],
		meta: "About 3,600 screenshots",
		name: "We Are Titan Image Pack",
		released: "28 Aug 2021",
		team: "brand",
		use: "Unpack it anywhere, such as your Pictures folder. Nothing goes into TF2.",
		verb: "Download",
	},
	{
		art: artIn("/extras/brand", 4, "/packs/core/logo.webp"),
		description:
			"The Titan sword, app icons, lockups, colours and wallpapers, with usage notes. Older and seasonal logos are in the old press kit.",
		id: "brand",
		kind: "pictures",
		links: [
			["Brand kit", "https://titan.tf/brand"],
			[
				"Old press kit",
				"https://www.dropbox.com/sh/7tz5o6cy5912kkv/AACzrSHxziykO98DD8uYliT1a?dl=0",
			],
		],
		meta: "Logos, icons and wallpapers",
		name: "Brand Kit",
		team: "brand",
		use: "For pictures, videos and sites about Titan. Nothing goes into TF2.",
		verb: "Open",
	},
];

const PREFIX = "extra-";

/** The extra's page address: `#downloads/extra-mvm-hud`. */
export const extraKey = (extra: Extra) => `${PREFIX}${extra.id}`;

export const extraByKey = (key: string): Extra | undefined =>
	key.startsWith(PREFIX)
		? EXTRAS.find((extra) => extra.id === key.slice(PREFIX.length))
		: undefined;
