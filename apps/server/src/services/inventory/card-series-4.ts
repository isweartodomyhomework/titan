// Trading Card Series 4: Titan EX (#1053), in its own file next to the other
// sets in card-series.ts, which releases it with them.
import type { CardDef } from "./card-series";

const S4_ART = "https://titan.tf/art/cards/series4";

/** Legacy ids of Series 4 (#1053), first and last. */
export const SERIES_4_RANGE = [3881, 3885] as const;

const BY_SARAH = "SFM art by Sarah.";

/** Shipped in Sarah's Main Menu Backgrounds mod, as one map's background. */
const menuScene = (map: string): string =>
	`It shipped as the ${map} background of her Main Menu Backgrounds mod, ported into TF2 by myst in 2021.`;

const exCard = (
	legacyId: number,
	slug: string,
	name: string,
	scene: string,
	where: string,
	quality: CardDef["quality"]
): CardDef => ({
	description: `${scene} ${where} ${BY_SARAH}`,
	image: `${S4_ART}/${slug}.png`,
	legacyId,
	name: `Trading Card Series 4: ${name}`,
	quality,
});

/**
 * Series 4: Titan EX (#1053), Sarah's own Titan scenes made in Source
 * Filmmaker: the four of her Main Menu Backgrounds mod and "Meanwhile at
 * titan HQ" from the front page. A premium set, so nothing below Rare: the two
 * one-scene shots are Rare, the two big crowd scenes Epic and titan HQ, the
 * one scene that is titan's own and not in the mod, Legendary.
 */
export const SERIES_4_CARDS: CardDef[] = [
	exCard(
		3881,
		"movie-night",
		"Movie Night",
		"Sarah's Titan SFM scene of a full cinema: Titan players in 3D glasses and Santa hats, popcorn in hand, watching the big screen.",
		menuScene("2Fort"),
		"Epic"
	),
	exCard(
		3882,
		"gravel-pit-night",
		"Gravel Pit Night",
		"Sarah's Titan SFM scene of Titan players out on the street at night under the moon, with a megaphone, a banjo and a Santa hat up front.",
		menuScene("Gravel Pit"),
		"Rare"
	),
	exCard(
		3883,
		"the-long-table",
		"The Long Table",
		"Sarah's Titan SFM scene of Titan players at a long dinner table, a Scout in a Santa hat at its head.",
		menuScene("Upward"),
		"Epic"
	),
	exCard(
		3884,
		"control-room",
		"Control Room",
		"Sarah's Titan SFM scene of a Scout in a Santa hat lounging in a chair before a wall of screens.",
		menuScene("Mann vs. Machine"),
		"Rare"
	),
	exCard(
		3885,
		"titan-hq",
		"Titan HQ",
		'Sarah\'s Titan SFM scene "Meanwhile at titan HQ": two mercenaries at a desk with a chessboard, a calculator and a megaphone.',
		"It hangs on titan.tf's front page.",
		"Legendary"
	),
];
