// The community pictures of the landing page's "This is Titan" reel, also the
// header art of Titan Desktop's Home page (apps/desktop/src/lib/scenes.ts).
// Plain data with no imports, so both apps can read it.

export interface Scene {
	alt: string;
	/** Shown under the print: only titles the makers gave their pictures. */
	caption?: string;
	/** File in /public/landing/scenes (960 x 540 WebP). */
	file: string;
}

/**
 * Fourteen pictures from the community wall (the old weare.titan.tf), picked
 * by hand: artwork without the game's HUD, chat or player names in it.
 */
export const TOP: Scene[] = [
	{
		alt: "A crowd of mercenaries gathered at night under a full moon, between two street lamps.",
		caption: "The Veterans",
		file: "veterans",
	},
	{
		alt: "The Engineer in a hard hat, leaning on a crate with a bottle in his hand.",
		file: "engineer",
	},
	{
		alt: "Mercenaries in Halloween costumes walking through flames, with a pumpkin-headed skeleton and a giant eye behind them.",
		caption: "Halloween",
		file: "halloween",
	},
	{
		alt: "The Scout pointing ahead, a baseball bat in his other hand.",
		file: "scout",
	},
	{
		alt: "Three mercenaries in winter outfits, one in a Santa hat, posing in pink light.",
		file: "winter-trio",
	},
	{
		alt: "A line-up of mercenaries with their weapons against a concrete wall.",
		file: "line-up",
	},
	{
		alt: "A group of masked mercenaries in Santa hats gathered around a glowing machine.",
		caption: "EXcitement Scrapped",
		file: "excitement",
	},
];

export const BOTTOM: Scene[] = [
	{
		alt: "Mercenaries sitting and lying around on wooden bleachers.",
		file: "bleachers",
	},
	{
		alt: "The Heavy with his arms crossed and a belt of bullets over his shoulder.",
		file: "heavy",
	},
	{
		alt: "Six mercenaries in blue and red winter outfits posing on an ammunition crate in purple light.",
		file: "ammo-crate",
	},
	{
		alt: "The Sniper holding up a jar and smiling at it.",
		file: "sniper",
	},
	{
		alt: "A Christmas tree, presents and stockings by a lit fireplace.",
		file: "fireplace",
	},
	{
		alt: "The Heavy reading a noticeboard with a Movie Night poster pinned to it.",
		file: "noticeboard",
	},
	{
		alt: "A Pyro in a blue hat and suit striking a thinking pose in a kitchen.",
		caption: "Grim EX",
		file: "kitchen",
	},
];
