// HUDs and extras from the titan.tf downloads page
// (apps/web/src/components/downloads/catalogue.ts). They are not Titan packs:
// each opens its own page or download in the browser.
import { type Art, artIn } from "./pack-art";

export interface Extra {
	art: Art;
	description: string;
	id: string;
	links: [label: string, url: string][];
	name: string;
	released?: string;
}

export const EXTRAS: Extra[] = [
	{
		art: artIn("/extras/mvm-hud", 3),
		description:
			"The upgrade HUD to use on Machine Attacks now. It has room for the long upgrade lists of the newer maps and comes in two looks: classic TF2 and Machine Attacks. Made by kamuixmod.",
		id: "mvm-hud",
		links: [["GameBanana", "https://gamebanana.com/mods/425789"]],
		name: "Enhanced MvM Upgrade HUD",
		released: "4 Feb 2023",
	},
	{
		art: artIn("/extras/premium-hud", 3),
		description:
			'The older "Blue Moon Update" HUD for Machine Attacks premium upgrades. Keep it only for older maps.',
		id: "premium-hud",
		links: [["GameBanana", "https://gamebanana.com/dl/377913"]],
		name: "Machine Attacks Premium Upgrades HUD v4.1",
		released: "30 Mar 2018",
	},
	{
		art: artIn("/extras/particles", 3),
		description:
			"Reduces particle effects in Machine Attacks for better performance.",
		id: "particles",
		links: [["GameBanana", "https://gamebanana.com/mods/395747"]],
		name: "Machine Attacks Particle Reduction Mod",
		released: "13 Aug 2022",
	},
	{
		art: artIn("/extras/mysthud", 2),
		description: "A clean, minimal TF2 HUD.",
		id: "mysthud",
		links: [
			["Download", "https://github.com/my3t/mysthud2/archive/master.zip"],
			["Website", "https://mysthud2.titan.tf"],
		],
		name: "mysthud2",
	},
	{
		art: artIn("/extras/brand", 4),
		description:
			"The Titan sword, app icons, lockups, colours and wallpapers, with usage notes. Older and seasonal logos are in the old press kit.",
		id: "brand",
		links: [
			["Brand kit", "https://titan.tf/brand"],
			[
				"Old press kit",
				"https://www.dropbox.com/sh/7tz5o6cy5912kkv/AACzrSHxziykO98DD8uYliT1a?dl=0",
			],
		],
		name: "Brand Kit",
	},
	{
		art: artIn("/extras/image-pack", 4),
		description:
			"Every picture from the We Are Titan site: about 3,600 screenshots of titan players, maps and moments.",
		id: "image-pack",
		links: [
			[
				"Download",
				"https://drive.google.com/file/d/13XwcXRZdN0ZhZaaQZH5eJNUGXADBXzB3/view?usp=sharing",
			],
		],
		name: "We Are Titan Image Pack",
		released: "28 Aug 2021",
	},
	{
		art: artIn("/extras/main-menu", 4),
		description:
			"Swaps TF2's four main menu backgrounds (2Fort, Gravel Pit, Upward and Mann vs. Machine) for Titan scenes made in SFM by Sarah, ported by myst. Custom HUDs with their own main menu hide them.",
		id: "main-menu",
		links: [
			[
				"Download",
				"https://drive.google.com/file/d/1gx81F3pKmX5dtjvTXm2cd3s6N3PFL02e/view?usp=sharing",
			],
		],
		name: "Main Menu Backgrounds Mod",
		released: "29 Aug 2021",
	},
];
