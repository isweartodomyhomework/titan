// Backdrops drawn for the in-game look (web backdrops.css): prints, then
// scenes. Part of AVATAR_FLAIR (flair-items-avatar.ts).
import { type FlairItem, flairItem } from "./flair-item";

export const LOOK_BACKDROPS: readonly FlairItem[] = [
	flairItem(
		"backdrop",
		"backdrop-crate",
		"Supply Crate",
		"Warm planks from the Mann Co. warehouse."
	),
	flairItem(
		"backdrop",
		"backdrop-bullseye",
		"Target Practice",
		"Red and cream rings. Aim for the head."
	),
	flairItem(
		"backdrop",
		"backdrop-hazard",
		"Hazard Tape",
		"Yellow and black. Keep clear of the cart."
	),
	flairItem(
		"backdrop",
		"backdrop-comic",
		"Comic Print",
		"Printed dots on warm paper."
	),
	flairItem(
		"backdrop",
		"backdrop-checker",
		"Finish Line",
		"The flag at the end of the track."
	),
	flairItem(
		"backdrop",
		"backdrop-camo",
		"Jungle Camo",
		"Good for hiding. Less good in a red shirt.",
		{
			quality: "Uncommon",
		}
	),
	flairItem(
		"backdrop",
		"backdrop-badlands",
		"Badlands Dusk",
		"Mesas, a low sun and a long day done.",
		{
			quality: "Uncommon",
		}
	),
	flairItem(
		"backdrop",
		"backdrop-sunburst",
		"Sunburst",
		"Poster rays that turn slowly.",
		{
			animated: true,
			quality: "Rare",
		}
	),
	flairItem(
		"backdrop",
		"backdrop-coldfront",
		"Coldfront",
		"Pines on the ridge and snow coming down.",
		{
			animated: true,
			quality: "Rare",
		}
	),
	flairItem(
		"backdrop",
		"backdrop-stage",
		"Stage Lights",
		"Velvet curtain, two beams, all eyes on you.",
		{
			animated: true,
			quality: "Epic",
		}
	),
	flairItem(
		"backdrop",
		"backdrop-australium",
		"Australium",
		"Solid gold with a slow shine.",
		{
			animated: true,
			quality: "Legendary",
		}
	),
];
